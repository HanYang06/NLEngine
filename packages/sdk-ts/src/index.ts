import { BUILDER_NAMES, installBuilders, type SdkBuilders } from "./generated/builders.js";
import { KIND_FIELDS } from "./generated/kinds.js";
import type { KindName, SettingsOf } from "./generated/kinds.js";

/**
 * SDK：给人用的那一半。
 *
 * 它只做四件事：摆节点、复用、声明绑定、把消息发出去。
 * 它**不求值**——数据怎么变成节点，是引擎的事。
 */

// 消息形状和引擎的 protocol.ts 一一对应。这里是结构镜像，
// 不引用引擎包，免得两个包的编译顺序互相绑死。
export type Up =
  | { t: "install"; doc: unknown; base?: number }
  | { t: "replace"; at: string; node: unknown; base?: number }
  | { t: "patch"; at: string; set: Record<string, unknown>; unset?: string[]; base?: number }
  | { t: "remove"; at: string; base?: number }
  | { t: "data"; patch: Record<string, unknown>; base?: number }
  | { t: "activate"; page: string; base?: number };

export type Down =
  | { t: "version"; v: number }
  | { t: "event"; nodeId: string; action: string; value?: string }
  | { t: "fault"; code: string; message: string }
  | { t: "resync"; expect: number }
  | { t: "geometry"; nodeId: string; x: number; y: number; width: number; height: number };

export interface SdkNode {
  id: string;
  kind: KindName;
  order: number;
  layout?: SdkNode[];
  settings?: Record<string, unknown>;
  bind?: Record<string, string>;
  on?: Record<string, string>;
  emit?: Record<string, unknown>;
  slot?: Record<string, unknown>;
  collection?: Record<string, unknown>;
  a11y?: Record<string, unknown>;
  class?: string;
  title?: string;
  source?: string;
}

const NODE_KEYS = new Set([
  "order",
  "layout",
  "bind",
  "on",
  "emit",
  "slot",
  "collection",
  "a11y",
  "class",
  "title",
  "source",
  "settings",
]);

/** 造节点时可以写：节点自己的字段 + 这个 kind 的 settings 字段（平铺，不套 settings） */
export type NodeInit<K extends KindName> = Omit<Partial<SdkNode>, "id" | "kind" | "settings"> &
  SettingsOf<K> & { settings?: SettingsOf<K> };

export interface SdkOptions {
  newId?: () => string;
}

function randomId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * 每种 kind 一个便捷方法：sdk.button({ text: "保存" })。
 * 这里故意用「类 + 接口合并」——方法是从 kinds.json 生成的，
 * 手写一遍 11 个方法只会多一份要对齐的契约。
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type, @typescript-eslint/no-unsafe-declaration-merging
export interface Sdk extends SdkBuilders {}

// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
export class Sdk {
  private newId: () => string;
  private send: (m: Up) => void = () => {};

  private eventHandlers: Array<(e: { nodeId: string; action: string; value?: string }) => void> = [];
  private faultHandlers: Array<(code: string, message: string) => void> = [];
  private resyncHandlers: Array<(expect: number) => void> = [];
  private geometryHandlers: Array<
    (g: { nodeId: string; x: number; y: number; width: number; height: number }) => void
  > = [];

  /** 引擎现在的版本号（由引擎推回来） */
  version = 0;

  constructor(opts: SdkOptions = {}) {
    this.newId = opts.newId ?? randomId;
  }

  // ---------------- 摆节点 ----------------

  /**
   * 造一个节点。id 在这一刻出生，之后不再变。
   * settings 的字段平铺在 init 里：`node("button", { text: "保存" })`
   */
  node<K extends KindName>(kind: K, init: NodeInit<K> = {} as NodeInit<K>): SdkNode {
    const out: SdkNode = { id: this.newId(), kind, order: 0 };
    const settings: Record<string, unknown> = {};
    const fields = KIND_FIELDS[kind] ?? {};

    for (const [key, value] of Object.entries(init as Record<string, unknown>)) {
      if (key === "settings") continue;
      if (NODE_KEYS.has(key)) {
        (out as unknown as Record<string, unknown>)[key] = value;
      } else if (key in fields) {
        settings[key] = value;
      } else {
        throw new Error("kind " + kind + " 没有 settings 字段：" + key);
      }
    }
    if (init.settings) Object.assign(settings, init.settings);
    if (Object.keys(settings).length > 0) out.settings = settings;
    return out;
  }

  /** 顺手把孩子的 order 排成 10、20、30…… */
  stack(children: SdkNode[]): SdkNode[] {
    return children.map((c, i) => ({ ...c, order: (i + 1) * 10 }));
  }

  collection(spec: {
    source: string;
    key: string;
    select?: string;
    templates: Record<string, SdkNode>;
    virtual?: boolean;
  }): Record<string, unknown> {
    return { ...spec };
  }

  document(
    root: SdkNode,
    init: {
      pages?: Array<{ id: string; title: string; route: string }>;
      active?: string;
      data?: Record<string, unknown>;
    } = {},
  ) {
    return {
      schema: "nlengine.tree/1",
      version: 1,
      root,
      pages: init.pages ?? [],
      active: init.active ?? "",
      data: init.data ?? {},
    };
  }

  /**
   * 窗口化：从完整数组里切出"看得见的那一段"。
   * 滚动位置和视口高度来自引擎的 geometry 回流。
   */
  windowSlice<T>(
    all: T[],
    opts: { offset: number; viewport: number; itemHeight: number; overscan?: number },
  ): { total: number; offset: number; items: T[] } {
    const { offset, viewport, itemHeight } = opts;
    const overscan = opts.overscan ?? 3;
    const count = Math.ceil(viewport / itemHeight) + overscan * 2;
    // 滚到底时 start 可能越过末尾，夹回来
    const start = Math.max(0, Math.min(Math.floor(offset / itemHeight) - overscan, all.length - count));
    const end = Math.min(all.length, start + count);
    return { total: all.length, offset: start, items: all.slice(start, end) };
  }

  // ---------------- 发消息 ----------------

  connect(send: (m: Up) => void): void {
    this.send = send;
  }

  install(doc: unknown): void {
    this.send({ t: "install", doc });
  }

  replace(at: string, node: SdkNode): void {
    this.send({ t: "replace", at, node });
  }

  patch(at: string, set: Record<string, unknown>, unset: string[] = []): void {
    this.send({ t: "patch", at, set, unset });
  }

  remove(at: string): void {
    this.send({ t: "remove", at });
  }

  data(patch: Record<string, unknown>): void {
    this.send({ t: "data", patch });
  }

  activate(page: string): void {
    this.send({ t: "activate", page });
  }

  // ---------------- 收消息 ----------------

  /** 把引擎推回来的消息喂给它 */
  receive(m: Down): void {
    switch (m.t) {
      case "version":
        this.version = m.v;
        break;
      case "event":
        for (const h of this.eventHandlers) h({ nodeId: m.nodeId, action: m.action, value: m.value });
        break;
      case "fault":
        for (const h of this.faultHandlers) h(m.code, m.message);
        break;
      case "resync":
        for (const h of this.resyncHandlers) h(m.expect);
        break;
      case "geometry":
        for (const h of this.geometryHandlers)
          h({ nodeId: m.nodeId, x: m.x, y: m.y, width: m.width, height: m.height });
        break;
    }
  }

  onEvent(cb: (e: { nodeId: string; action: string; value?: string }) => void): void {
    this.eventHandlers.push(cb);
  }

  onFault(cb: (code: string, message: string) => void): void {
    this.faultHandlers.push(cb);
  }

  onResync(cb: (expect: number) => void): void {
    this.resyncHandlers.push(cb);
  }

  /** 滚动/尺寸变化：窗口化靠它算可见区间 */
  onGeometry(cb: (g: { nodeId: string; x: number; y: number; width: number; height: number }) => void): void {
    this.geometryHandlers.push(cb);
  }
}

// 把 per-kind 方法挂上去（生成的接口负责类型）
installBuilders(Sdk.prototype as unknown as Record<string, unknown>, BUILDER_NAMES);
