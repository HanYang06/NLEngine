import type {
  A11y,
  Collection,
  InboundMessage,
  NodeAction,
  EventPayload,
  EventType,
  OutboundMessage,
  TreeDocument,
  ViewportInfo,
} from "@hanyang06/protocol";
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
export type Up = InboundMessage;
export type Down = OutboundMessage;

/** 去掉 base 之后的单条消息（Omit 不会自动分配联合，得自己写） */
type WithoutBase<T> = T extends unknown ? Omit<T, "base"> : never;

/** 引擎推回来的事件 */
export interface SdkEvent {
  nodeId: string;
  targetId?: string;
  /** 事件来自集合实例时的集合节点 id。 */
  collectionId?: string;
  /** 事件来自集合实例时的稳定条目 key。 */
  itemKey?: string;
  type: string;
  action: string;
  value?: string;
  prevent?: boolean;
  payload?: EventPayload;
}

export interface SdkNode {
  id: string;
  kind: KindName;
  /** 兄弟排序号；不写就按它在 layout 里的位置算（document() 会补成 10/20/30…） */
  order?: number;
  layout?: SdkNode[];
  settings?: Record<string, unknown>;
  bind?: Record<string, string>;
  on?: Partial<Record<EventType, NodeAction>>;
  slot?: Record<string, unknown>;
  collection?: Collection;
  a11y?: A11y;
  class?: string;
  title?: string;
  hidden?: boolean;
  /** 书写方向；会继承到整棵子树。 */
  dir?: "ltr" | "rtl" | "auto";
}

const NODE_KEYS = new Set([
  "order",
  "layout",
  "bind",
  "on",
  "slot",
  "collection",
  "a11y",
  "class",
  "title",
  "hidden",
  "dir",
  "settings",
]);

/** 造节点时可以写：节点自己的字段 + 这个 kind 的 settings 字段（平铺，不套 settings） */
type OptionalSettings<K extends KindName> = keyof SettingsOf<K> extends never
  ? Record<never, never>
  : Partial<SettingsOf<K>>;

export type NodeInit<K extends KindName> = Omit<Partial<SdkNode>, "id" | "kind" | "settings"> &
  OptionalSettings<K> & { settings?: SettingsOf<K> };

/** 自定义 kind 的初始化：只接受节点字段与 settings，settings 的类型由调用方给，不按 KIND_FIELDS 校验 */
export type CustomNodeInit<Settings extends Record<string, unknown>> = Omit<
  Partial<SdkNode>,
  "id" | "kind" | "settings"
> & { settings?: Settings };

export interface SdkOptions {
  newId?: () => string;
}

function randomId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * 每种 kind 一个便捷方法：`sdk.button({ text: "保存" })`。
 * 这里故意用「类 + 接口合并」——方法是从 kinds.json 生成的，
 * 手写一遍 11 个方法只会多一份要对齐的契约。
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type, @typescript-eslint/no-unsafe-declaration-merging
export interface Sdk extends SdkBuilders {}

// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
export class Sdk {
  private newId: () => string;
  private send: (m: Up) => void = () => {};

  private eventHandlers: Array<(e: SdkEvent) => void> = [];
  private faultHandlers: Array<(code: string, message: string) => void> = [];
  private resyncHandlers: Array<(expect: number) => void> = [];
  private geometryHandlers: Array<
    (g: { nodeId: string; x: number; y: number; width: number; height: number }) => void
  > = [];
  private viewportHandlers: Array<(v: ViewportInfo) => void> = [];

  /** 引擎现在的版本号（由引擎推回来） */
  version = 0;

  constructor(opts: SdkOptions = {}) {
    this.newId = opts.newId ?? randomId;
  }

  /** 给 UI / Handle 使用的 id 出生器，和 node() 共用同一个序列。 */
  createId(): string {
    return this.newId();
  }

  // ---------------- 摆节点 ----------------

  /**
   * 造一个节点。id 在这一刻出生，之后不再变。
   * settings 的字段平铺在 init 里：`node("button", { text: "保存" })`
   */
  node<K extends KindName>(kind: K, init: NodeInit<K> = {} as NodeInit<K>): SdkNode {
    const out: SdkNode = { id: this.newId(), kind };
    const settings: Record<string, unknown> = {};
    const fields = KIND_FIELDS[kind] ?? {};

    for (const [key, value] of Object.entries(init as Record<string, unknown>)) {
      if (key === "settings") continue;
      // 契约声明过的字段优先：card.title 这类和节点字段同名的，按 settings 处理，
      // 否则会被当成节点级标题静默吞掉。节点级的 title 请创建后再设置。
      if (key in fields) {
        settings[key] = value;
      } else if (NODE_KEYS.has(key)) {
        (out as unknown as Record<string, unknown>)[key] = value;
      } else {
        throw new Error("kind " + kind + " 没有 settings 字段：" + key);
      }
    }
    if (init.settings) Object.assign(settings, init.settings);
    if (Object.keys(settings).length > 0) out.settings = settings;
    return out;
  }

  /**
   * 造一个自定义 kind 的节点（引擎侧要先 defineKind 注册同名 kind）。
   * kind 接受任意字符串；settings 的类型由调用方通过泛型给出，SDK 不按内置
   * KIND_FIELDS 校验，字段契约交给引擎 defineKind.fields 在安装时校验。
   */
  customNode<Settings extends Record<string, unknown>>(
    kind: string,
    init: CustomNodeInit<Settings> = {} as CustomNodeInit<Settings>,
  ): SdkNode {
    // SdkNode.kind 保持封闭的 KindName 联合；自定义 kind 的合法性由引擎 defineKind/validate 负责。
    const out: SdkNode = { id: this.newId(), kind: kind as KindName };
    for (const [key, value] of Object.entries(init as Record<string, unknown>)) {
      if (key === "settings") continue;
      if (NODE_KEYS.has(key)) {
        (out as unknown as Record<string, unknown>)[key] = value;
      } else {
        throw new Error("自定义 kind " + kind + " 的 init 只接受节点字段与 settings：" + key);
      }
    }
    if (init.settings !== undefined) out.settings = { ...init.settings };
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
    window?: { itemHeight: number };
  }): Collection {
    return { ...spec };
  }

  document(
    root: SdkNode,
    init: {
      pages?: Array<{ id: string; title: string; route: string }>;
      active?: string;
      data?: Record<string, unknown>;
    } = {},
  ): TreeDocument {
    return {
      schema: "nlframework.tree/1",
      version: 1,
      root: this.withOrder(root, 0),
      pages: init.pages ?? [],
      active: init.active ?? "",
      data: init.data ?? {},
    };
  }

  /** 为没写 order 的节点按 layout 位置补 10/20/30…，模板也一起补 */
  private withOrder(node: SdkNode, index: number): SdkNode {
    const out: SdkNode = {
      ...node,
      order: typeof node.order === "number" ? node.order : (index + 1) * 10,
    };
    if (node.layout) out.layout = node.layout.map((child, i) => this.withOrder(child, i));
    if (node.collection) {
      const templates: Record<string, SdkNode> = {};
      for (const [name, template] of Object.entries(node.collection.templates)) {
        templates[name] = this.withOrder(template as SdkNode, 0);
      }
      out.collection = { ...node.collection, templates };
    }
    return out;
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
    if (!(Number.isFinite(itemHeight) && itemHeight > 0)) {
      throw new Error("windowSlice 的 itemHeight 必须是正数，现在是 " + String(itemHeight));
    }
    const overscan = opts.overscan ?? 3;
    const count = Math.ceil(viewport / itemHeight) + overscan * 2;
    // 滚到底时 start 可能越过末尾，夹回来
    const start = Math.max(0, Math.min(Math.floor(offset / itemHeight) - overscan, all.length - count));
    const end = Math.min(all.length, start + count);
    return { total: all.length, offset: start, items: all.slice(start, end) };
  }

  // ---------------- 发消息 ----------------

  /** 已发出去、还没收到引擎回执的条数 */
  private pending = 0;

  /**
   * 基版本 = 已确认版本 + 在途条数。
   * 同步直连时回执立刻回来，两下相等；异步通道（WebSocket）上连着发两条也不会 stale。
   * 回执晚到时只清在途计数，不会把版本号往回拨。
   */
  private sendWithBase(msg: WithoutBase<Up>): void {
    const base = this.version + this.pending;
    this.pending++;
    this.send({ ...msg, base } as Up);
  }

  connect(send: (m: Up) => void): void {
    this.send = send;
  }

  install(doc: TreeDocument): void {
    this.sendWithBase({ t: "install", doc });
  }

  replace(at: string, node: SdkNode): void {
    this.sendWithBase({ t: "replace", at, node });
  }

  insert(parent: string, node: SdkNode, before?: string): void {
    this.sendWithBase({ t: "insert", parent, node, ...(before === undefined ? {} : { before }) });
  }

  patch(at: string, set: Record<string, unknown>, unset: string[] = []): void {
    this.sendWithBase({ t: "patch", at, set, unset });
  }

  remove(at: string): void {
    this.sendWithBase({ t: "remove", at });
  }

  move(at: string, parent: string, order?: number, before?: string): void {
    this.sendWithBase({
      t: "move",
      at,
      parent,
      ...(order === undefined ? {} : { order }),
      ...(before === undefined ? {} : { before }),
    });
  }

  data(patch: Record<string, unknown>): void {
    this.sendWithBase({ t: "data", patch });
  }

  activate(page: string): void {
    this.sendWithBase({ t: "activate", page });
  }

  focus(at: string): void {
    this.sendWithBase({ t: "focus", at });
  }

  scrollTo(at: string, x: number, y: number): void {
    this.sendWithBase({ t: "scrollTo", at, x, y });
  }

  // ---------------- 收消息 ----------------

  /** 把引擎推回来的消息喂给它 */
  receive(m: Down): void {
    switch (m.t) {
      case "version":
        this.version = m.v;
        if (this.pending > 0) this.pending--;
        break;
      case "event":
        for (const h of this.eventHandlers)
          h({
            nodeId: m.nodeId,
            ...(m.targetId !== undefined ? { targetId: m.targetId } : {}),
            ...(m.collectionId !== undefined ? { collectionId: m.collectionId } : {}),
            ...(m.itemKey !== undefined ? { itemKey: m.itemKey } : {}),
            type: m.type,
            action: m.action,
            ...(m.value !== undefined ? { value: m.value } : {}),
            ...(m.prevent !== undefined ? { prevent: m.prevent } : {}),
            ...(m.payload !== undefined ? { payload: m.payload } : {}),
          });
        break;
      case "fault":
        for (const h of this.faultHandlers) h(m.code, m.message);
        break;
      case "resync":
        // 引擎说「我在第 expect 版」：以它为准，在途的全作废
        this.version = m.expect;
        this.pending = 0;
        for (const h of this.resyncHandlers) h(m.expect);
        break;
      case "geometry":
        for (const h of this.geometryHandlers)
          h({ nodeId: m.nodeId, x: m.x, y: m.y, width: m.width, height: m.height });
        break;
      case "viewport":
        for (const h of this.viewportHandlers)
          h({ width: m.width, height: m.height, dpr: m.dpr, orientation: m.orientation });
        break;
    }
  }

  /** 订阅引擎推回来的事件；返回退订函数 */
  onEvent(cb: (e: SdkEvent) => void): () => void {
    this.eventHandlers.push(cb);
    return () => this.offEvent(cb);
  }

  offEvent(cb: (e: SdkEvent) => void): void {
    this.eventHandlers = this.eventHandlers.filter((h) => h !== cb);
  }

  onFault(cb: (code: string, message: string) => void): () => void {
    this.faultHandlers.push(cb);
    return () => this.offFault(cb);
  }

  offFault(cb: (code: string, message: string) => void): void {
    this.faultHandlers = this.faultHandlers.filter((h) => h !== cb);
  }

  onResync(cb: (expect: number) => void): () => void {
    this.resyncHandlers.push(cb);
    return () => this.offResync(cb);
  }

  offResync(cb: (expect: number) => void): void {
    this.resyncHandlers = this.resyncHandlers.filter((h) => h !== cb);
  }

  /** 滚动/尺寸变化：窗口化靠它算可见区间 */
  onGeometry(
    cb: (g: { nodeId: string; x: number; y: number; width: number; height: number }) => void,
  ): () => void {
    this.geometryHandlers.push(cb);
    return () => this.offGeometry(cb);
  }

  offGeometry(
    cb: (g: { nodeId: string; x: number; y: number; width: number; height: number }) => void,
  ): void {
    this.geometryHandlers = this.geometryHandlers.filter((h) => h !== cb);
  }

  /** 浏览器视口变化（宽度、高度、dpr、朝向）；服务端用它决定发哪棵树。 */
  onViewport(cb: (v: ViewportInfo) => void): () => void {
    this.viewportHandlers.push(cb);
    return () => this.offViewport(cb);
  }

  offViewport(cb: (v: ViewportInfo) => void): void {
    this.viewportHandlers = this.viewportHandlers.filter((h) => h !== cb);
  }
}

// 把 per-kind 方法挂上去（生成的接口负责类型）
installBuilders(Sdk.prototype as unknown as Record<string, unknown>, BUILDER_NAMES);

export { Handle, type HandleHost, type ComponentIdentity } from "./handle.js";
export { attachSdk, type SdkSocket, type AttachSdkOptions } from "./transport.js";
export { BREAKPOINTS, breakpointOf, type Breakpoint } from "./breakpoints.js";
export { Ui, createUi, type UiOptions, type MountOptions, type PageEntry } from "./ui.js";
export { defineComponent, type ComponentDefinition, type ComponentFactory } from "./component.js";
export { ComponentRegistry, type ComponentRegistryEntry } from "./registry.js";
export { definePackage, type ComponentPackage } from "./package.js";
export {
  App,
  Outlet,
  Router,
  createApp,
  definePage,
  type AppOptions,
  type PageDefinition,
  type RouteMatch,
  type RouteResult,
  type RouteState,
  type PageHead,
  type RouteHeadValue,
  type ShellHandle,
} from "./app.js";
export { bindDocumentHead, type DocumentHeadBinding, type DocumentHeadTarget } from "./head.js";
export {
  bindRouteTransitions,
  type RouteTransitionBinding,
  type RouteTransitionOptions,
  type RouteTransitionTarget,
} from "./transitions.js";
export {
  bindRouterHistory,
  type HistoryBinding,
  type HistoryMode,
  type HistoryOptions,
  type HistoryTarget,
} from "./history.js";
export {
  PageDef,
  SectionDef,
  CardDef,
  StackDef,
  GridDef,
  FormDef,
  layoutComponents,
  layoutPackage,
} from "./components/layout.js";
