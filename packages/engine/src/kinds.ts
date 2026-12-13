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
const num = (v: number | undefined): string | null => (v === undefined ? null : String(v));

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
  host.setVar(h.el, "--nl-gap", s?.gap === undefined ? null : px(s.gap));
  host.setVar(h.el, "--nl-w", px(s?.size?.width));
  host.setVar(h.el, "--nl-h", px(s?.size?.height));
  host.setVar(h.el, "--nl-min-w", px(s?.minSize?.width));
  host.setVar(h.el, "--nl-min-h", px(s?.minSize?.height));
  host.setVar(h.el, "--nl-max-w", px(s?.maxSize?.width));
  host.setVar(h.el, "--nl-max-h", px(s?.maxSize?.height));
  host.setVar(h.el, "--nl-pad", px(s?.padding));
  host.setVar(h.el, "--nl-grow", num(s?.grow));
  host.setVar(h.el, "--nl-shrink", num(s?.shrink));
  host.setVar(h.el, "--nl-basis", px(s?.basis));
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
  host.setAttr(h.el, "aria-labelledby", a?.labelledBy ?? null);
  host.setAttr(h.el, "aria-describedby", a?.describedBy ?? null);
  host.setAttr(h.el, "aria-live", a?.live ?? null);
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

/** 下拉选项的运行时形状；契约里的 "options" 类型由引擎校验 */
interface SelectOption {
  value: string;
  label?: string;
}

function parseOptions(raw: unknown): SelectOption[] {
  if (!Array.isArray(raw)) return [];
  const out: SelectOption[] = [];
  for (const item of raw) {
    if (item === null || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.value !== "string") continue;
    out.push({ value: rec.value, label: typeof rec.label === "string" ? rec.label : rec.value });
  }
  return out;
}

const textarea: Kind = {
  create({ host }) {
    const el = host.create("textarea");
    return { el, container: el, parts: {} };
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-textarea");
    const { host, node } = ctx;
    host.setAttr(h.el, "placeholder", str(node, "placeholder"));
    const rows = val(node, "rows");
    host.setAttr(h.el, "rows", typeof rows === "number" ? String(rows) : null);
    if (host.isComposing?.(h.el)) return;
    const v = str(node, "value");
    if (host.readValue?.(h.el) !== v) {
      if (host.setProp) host.setProp(h.el, "value", v);
      else host.setAttr(h.el, "value", v);
    }
  },
};

const checkbox: Kind = {
  create({ host }) {
    const el = host.create("label");
    const box = host.create("input");
    host.setAttr(box, "type", "checkbox");
    const text = host.create("span");
    host.setClass(text, "nl-checkbox__label");
    host.insert(el, box, null);
    host.insert(el, text, null);
    return { el, container: el, parts: { box, text } };
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-checkbox");
    const { host, node } = ctx;
    const checked = Boolean(val(node, "checked"));
    host.setText(h.parts.text!, str(node, "label"));
    if (host.setProp) host.setProp(h.parts.box!, "checked", checked);
    else host.setAttr(h.parts.box!, "checked", checked ? "true" : null);
  },
};

/** 选项签名缓存：只有选项变了才重建 option 元素，避免每次数据更新都打断下拉框 */
const optionsSignature = new WeakMap<object, string>();

const select: Kind = {
  create({ host }) {
    const el = host.create("select");
    return { el, container: el, parts: {} };
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-select");
    const { host, node } = ctx;
    const options = parseOptions(val(node, "options"));
    const signature = JSON.stringify(options);
    if (optionsSignature.get(h.el as object) !== signature) {
      host.clear(h.el);
      for (const option of options) {
        const el = host.create("option");
        host.setAttr(el, "value", option.value);
        host.setText(el, option.label ?? option.value);
        host.insert(h.el, el, null);
      }
      optionsSignature.set(h.el as object, signature);
    }
    const v = str(node, "value");
    if (host.readValue?.(h.el) !== v) {
      if (host.setProp) host.setProp(h.el, "value", v);
      else host.setAttr(h.el, "value", v);
    }
  },
};

/** 模态的 open 状态：用来判断「真的变了」才叫宿主开/关 */
const modalOpen = new WeakMap<object, boolean>();

const modal: Kind = {
  create({ host }) {
    const el = host.create("div");
    host.setAttr(el, "tabindex", "-1");
    return { el, container: el, parts: {} };
  },
  update(ctx, h) {
    const { host, node } = ctx;
    applyCommon(ctx, h, "nl-modal");
    // a11y.role 优先；没写就按对话框给角色
    if (!node.a11y?.role) host.setAttr(h.el, "role", "dialog");
    host.setAttr(h.el, "aria-modal", "true");

    const open = Boolean(val(node, "open"));
    const was = modalOpen.get(h.el as object) ?? false;
    if (open && !was) host.enterModal?.(h.el);
    if (!open && was) host.exitModal?.(h.el);
    modalOpen.set(h.el as object, open);
  },
  destroy(ctx, h) {
    if (!modalOpen.get(h.el as object)) return;
    modalOpen.set(h.el as object, false);
    ctx.host.exitModal?.(h.el);
  },
};

const tabs: Kind = {
  create({ host }) {
    const el = host.create("div");
    host.setAttr(el, "role", "tablist");
    return { el, container: el, parts: {} };
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-tabs");
    if (!ctx.node.a11y?.role) ctx.host.setAttr(h.el, "role", "tablist");
  },
};

const tab: Kind = {
  create({ host }) {
    const el = host.create("button");
    host.setAttr(el, "type", "button");
    host.setAttr(el, "role", "tab");
    return { el, container: el, parts: {} };
  },
  update(ctx, h) {
    const { host, node } = ctx;
    applyCommon(ctx, h, "nl-tab");
    if (!node.a11y?.role) host.setAttr(h.el, "role", "tab");
    host.setText(h.el, str(node, "label"));
    const selected = Boolean(val(node, "selected"));
    // 漫游 tabindex：只有选中的那个在 Tab 顺序里，其余靠方向键
    host.setAttr(h.el, "aria-selected", selected ? "true" : "false");
    host.setAttr(h.el, "tabindex", selected ? "0" : "-1");
    const controls = str(node, "controls");
    host.setAttr(h.el, "aria-controls", controls || null);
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
  textarea,
  checkbox,
  select,
  modal,
  tabs,
  tab,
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
