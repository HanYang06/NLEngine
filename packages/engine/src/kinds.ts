import type { El, Host } from "./host.js";
import { KIND_FIELDS, type SettingType } from "./generated/kinds.js";
import type { Node, Slot } from "./types.js";

export interface Handle {
  el: El;
  /** 子节点插到哪里（有内部分区的组件，不是 el 本身） */
  container: El;
  parts: Record<string, El>;
}

export interface KindCtx {
  host: Host;
  node: Node;
}

export interface Kind {
  create(ctx: KindCtx): Handle;
  update(ctx: KindCtx, h: Handle): void;
  /** 卸载时释放组件自己的资源（监听、RAF、ResizeObserver 等）。 */
  destroy?(ctx: KindCtx, h: Handle): void;
  /** 自定义 kind 的 settings 契约；核心 kind 用生成表。 */
  readonly fields?: Record<string, SettingType>;
}

// ---------------------------------------------------------------- 公共部分

const px = (v: string | number | undefined): string | null =>
  v === undefined ? null : typeof v === "number" ? v + "px" : v;

const val = (n: Node, key: string): unknown => n.settings?.[key];
const str = (n: Node, key: string, fallback = ""): string => {
  const v = val(n, key);
  return v === undefined || v === null ? fallback : String(v);
};

function applySlot(ctx: KindCtx, h: Handle): void {
  const { host, node } = ctx;
  const s: Slot | undefined = node.slot;
  host.setAttr(h.el, "data-flow", s?.flow ?? null);
  host.setAttr(h.el, "data-align", s?.align ?? null);
  host.setAttr(h.el, "data-justify", s?.justify ?? null);
  host.setAttr(h.el, "data-items", s?.items ?? null);
  host.setAttr(h.el, "data-scroll", s?.scroll ?? null);
  host.setAttr(h.el, "data-span", s?.span === undefined ? null : String(s.span));
  host.setVar(h.el, "--nl-gap", s?.gap === undefined ? null : px(s.gap));
  host.setVar(h.el, "--nl-w", px(s?.size?.width));
  host.setVar(h.el, "--nl-h", px(s?.size?.height));
}

export function applyCommon(ctx: KindCtx, h: Handle, base: string): void {
  const { host, node } = ctx;
  host.setAttr(h.el, "data-nl-id", node.id);
  host.setAttr(h.el, "data-kind", node.kind);
  // title 是开发期标签，不是 HTML 的 title（不弹提示）
  host.setAttr(h.el, "data-nl-title", node.title ?? null);
  host.setClass(h.el, [base, node.class].filter(Boolean).join(" ") || null);
  const a = node.a11y;
  host.setAttr(h.el, "role", a?.role ?? null);
  host.setAttr(h.el, "aria-label", a?.label ?? null);
  host.setAttr(h.el, "aria-description", a?.description ?? null);
  // 布尔类 settings 统一落成 data-*，样式只认一套
  const fields = KIND_FIELDS[node.kind as keyof typeof KIND_FIELDS] ?? {};
  for (const key of Object.keys(fields)) {
    if (fields[key] === "boolean") host.setAttr(h.el, "data-" + key, val(node, key) ? "true" : null);
  }
  applySlot(ctx, h);
}

// ---------------------------------------------------------------- 构造器

interface PartDef {
  name: string;
  tag: string;
  cls: string;
  /** 挂到哪个 part 里；不写就挂根 */
  in?: string;
}

interface ComposedOptions {
  container?: string;
  fill?: Record<string, string>;
  extra?: (ctx: KindCtx, h: Handle) => void;
}

function composed(tag: string, base: string, defs: PartDef[], opt: ComposedOptions = {}): Kind {
  return {
    create({ host }) {
      const el = host.create(tag);
      const parts: Record<string, El> = {};
      for (const d of defs) {
        const e = host.create(d.tag);
        host.setClass(e, d.cls);
        const parent = d.in ? (parts[d.in] ?? el) : el;
        host.insert(parent, e, null);
        parts[d.name] = e;
      }
      const container = opt.container ? (parts[opt.container] ?? el) : el;
      return { el, container, parts };
    },
    update(ctx, h) {
      applyCommon(ctx, h, base);
      for (const [part, key] of Object.entries(opt.fill ?? {})) {
        const target = h.parts[part];
        if (target) ctx.host.setText(target, str(ctx.node, key));
      }
      opt.extra?.(ctx, h);
    },
  };
}

const box = (tag: string, base: string): Kind => composed(tag, base, []);

// ---------------------------------------------------------------- 结构件

const row: Kind = {
  ...composed("div", "nl-row", []),
  update(ctx, h) {
    applyCommon(ctx, h, "nl-row");
    ctx.host.setAttr(h.el, "data-spread", val(ctx.node, "spread") ? "true" : null);
  },
};

// ---------------------------------------------------------------- 内容件

const textKind: Kind = {
  create({ host }) {
    const el = host.create("span");
    return { el, container: el, parts: {} };
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-text");
    ctx.host.setAttr(h.el, "data-variant", str(ctx.node, "kind", "body"));
    ctx.host.setText(h.el, str(ctx.node, "text"));
  },
};

const button: Kind = {
  create({ host }) {
    const el = host.create("button");
    host.setAttr(el, "type", "button");
    return { el, container: el, parts: {} };
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-button");
    ctx.host.setAttr(h.el, "data-variant", str(ctx.node, "variant", "default"));
    ctx.host.setText(h.el, str(ctx.node, "text"));
  },
};

const input: Kind = {
  create({ host }) {
    const el = host.create("input");
    host.setAttr(el, "type", "text");
    return { el, container: el, parts: {} };
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-input");
    ctx.host.setAttr(h.el, "placeholder", str(ctx.node, "placeholder"));
    // 输入法合成期间（拼音打一半）绝不能写 value，否则候选框会被打断
    if (ctx.host.isComposing?.(h.el)) return;
    // 受控值：和当前值一样就不写（否则光标会跳到末尾）
    // 写的是 property，不是 attribute——attribute 只改默认值，用户输入过之后就不生效了
    const v = str(ctx.node, "value");
    if (ctx.host.readValue?.(h.el) !== v) {
      if (ctx.host.setProp) ctx.host.setProp(h.el, "value", v);
      else ctx.host.setAttr(h.el, "value", v);
    }
  },
};

// ---------------------------------------------------------------- 自定义 kind

export interface KindDefinition {
  name: string;
  tag?: string;
  baseClass?: string;
  fields?: Record<string, SettingType>;
  create?(ctx: KindCtx): Handle;
  update?(ctx: KindCtx, h: Handle): void;
  destroy?(ctx: KindCtx, h: Handle): void;
}

/**
 * 第三方 kind 的公开入口：自动补公共属性、settings 校验表、boolean data-* 和 destroy。
 * 自定义 create 只在需要多分区结构时提供；默认创建一个 tag 根元素。
 */
export function defineKind(def: KindDefinition): Kind {
  if (!def.name) throw new Error("kind 必须有 name");
  return {
    fields: def.fields,
    destroy: def.destroy,
    create(ctx) {
      if (def.create) return def.create(ctx);
      const el = ctx.host.create(def.tag ?? "div");
      return { el, container: el, parts: {} };
    },
    update(ctx, h) {
      applyCommon(ctx, h, def.baseClass ?? "");
      for (const [key, type] of Object.entries(def.fields ?? {})) {
        if (type === "boolean") {
          ctx.host.setAttr(h.el, "data-" + key, val(ctx.node, key) ? "true" : null);
        }
      }
      def.update?.(ctx, h);
    },
  };
}
// ---------------------------------------------------------------- 注册表

/**
 * 引擎自带的核心组件：只是把树摆出来所需的最小集合。
 * 业务组件不在这里——由应用通过 EngineOptions.kinds 提供，样式也由应用自己带。
 */
export const defaultKinds: Record<string, Kind> = {
  app: box("div", "nl-app"),
  column: box("div", "nl-column"),
  row,
  list: box("div", "nl-list"),
  text: textKind,
  button,
  input,
};

/** kind 不认得时的兜底：照样挂上去，但一眼能看出是未知的 */
export const fallbackKind: Kind = {
  create({ host }) {
    const el = host.create("div");
    return { el, container: el, parts: {} };
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-unknown");
  },
};
