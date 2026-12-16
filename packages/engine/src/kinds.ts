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
  /** 节点真正挂到 DOM 后的幂等钩子（初始 open 的模态等需要） */
  mounted?(ctx: KindCtx, h: Handle): void;
  /** 卸载时释放组件自己的资源（监听、RAF、ResizeObserver 等）。 */
  destroy?(ctx: KindCtx, h: Handle): void;
  /**
   * 接管服务端已渲染的既有 DOM（hydration）。el 是按 data-nl-id 找到的该节点根元素。
   * 返回 null 表示不支持/结构不匹配；Engine 会记 hydration fault 并完整回退 install。
   */
  hydrate?(ctx: KindCtx, el: El): Handle | null;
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
const setDisabled = (host: Host, el: El, disabled: boolean): void => {
  if (host.setProp) host.setProp(el, "disabled", disabled);
  else host.setAttr(el, "disabled", disabled ? "true" : null);
};
const intAttr = (v: unknown): string | null =>
  typeof v === "number" && Number.isFinite(v) ? String(v) : null;
/** 原生布尔属性走 property；没有 setProp 的宿主退回布尔 attribute。 */
const setFlag = (host: Host, el: El, prop: string, attr: string, on: boolean): void => {
  if (host.setProp) host.setProp(el, prop, on);
  else host.setAttr(el, attr, on ? "true" : null);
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

  // slot 的实际 CSS 属性用元素级声明，保证压过 kind 默认规则；缺省则清掉，回到组件默认。
  if (!host.setStyle) return;
  const justify: Record<string, string> = {
    start: "flex-start",
    center: "center",
    end: "flex-end",
    between: "space-between",
    around: "space-around",
  };
  const items: Record<string, string> = {
    start: "flex-start",
    center: "center",
    end: "flex-end",
    stretch: "stretch",
    baseline: "baseline",
  };
  const align: Record<string, string> = { start: "flex-start", center: "center", stretch: "stretch" };
  let direction: string | null = null;
  let wrap: string | null = null;
  if (s?.flow === "row") [direction, wrap] = ["row", "nowrap"];
  else if (s?.flow === "column") [direction, wrap] = ["column", "nowrap"];
  else if (s?.flow === "row-wrap") [direction, wrap] = ["row", "wrap"];
  else if (s?.flow === "column-wrap") [direction, wrap] = ["column", "wrap"];
  let overflowX: string | null = s?.overflow ?? null;
  let overflowY: string | null = s?.overflow ?? null;
  if (s?.scroll === "x" || s?.scroll === "both") overflowX = "auto";
  if (s?.scroll === "y" || s?.scroll === "both") overflowY = "auto";
  const declared: Array<[string, string | null]> = [
    ["width", px(s?.size?.width)],
    ["height", px(s?.size?.height)],
    ["min-width", px(s?.minSize?.width)],
    ["min-height", px(s?.minSize?.height)],
    ["max-width", px(s?.maxSize?.width)],
    ["max-height", px(s?.maxSize?.height)],
    ["padding", px(s?.padding)],
    ["margin", px(s?.margin)],
    ["gap", px(s?.gap)],
    ["aspect-ratio", s?.aspectRatio === undefined ? null : String(s.aspectRatio)],
    ["flex-grow", num(s?.grow)],
    ["flex-shrink", num(s?.shrink)],
    ["flex-basis", px(s?.basis)],
    ["flex-direction", direction],
    ["flex-wrap", wrap],
    ["justify-content", s?.justify ? (justify[s.justify] ?? null) : null],
    ["align-items", s?.items ? (items[s.items] ?? null) : null],
    ["align-self", s?.align ? (align[s.align] ?? null) : null],
    ["overflow-x", overflowX],
    ["overflow-y", overflowY],
    ["grid-area", s?.gridArea ?? null],
    ["grid-column", s?.gridColumn ?? null],
    ["grid-row", s?.gridRow ?? null],
    ["justify-self", s?.justifySelf ?? null],
    ["position", s?.position ?? null],
    ["top", px(s?.top)],
    ["right", px(s?.right)],
    ["bottom", px(s?.bottom)],
    ["left", px(s?.left)],
    ["z-index", num(s?.zIndex)],
  ];
  for (const [property, value] of declared) host.setStyle(h.el, property, value);
}

/** 记录 tabindex 是否由 a11y.tabIndex 写入；避免缺省时清掉 kind 自己的 roving tabindex。 */
const tabIndexFromA11y = new WeakMap<object, boolean>();

export function applyCommon(ctx: KindCtx, h: Handle, base: string): void {
  const { host, node } = ctx;
  host.setAttr(h.el, "id", node.id);
  host.setAttr(h.el, "data-nl-id", node.id);
  host.setAttr(h.el, "data-nl-hidden", node.hidden ? "true" : null);
  host.setAttr(h.el, "data-kind", node.kind);
  // title 是开发期标签，不是 HTML 的 title（不弹提示）
  host.setAttr(h.el, "data-nl-title", node.title ?? null);
  host.setAttr(h.el, "dir", node.dir ?? null);
  host.setClass(h.el, [base, node.class].filter(Boolean).join(" ") || null);
  const a = node.a11y;
  host.setAttr(h.el, "role", a?.role ?? null);
  if (typeof a?.tabIndex === "number") {
    host.setAttr(h.el, "tabindex", String(a.tabIndex));
    tabIndexFromA11y.set(h.el as object, true);
  } else if (tabIndexFromA11y.get(h.el as object)) {
    host.setAttr(h.el, "tabindex", null);
    tabIndexFromA11y.delete(h.el as object);
  }
  host.setAttr(h.el, "aria-label", a?.label ?? null);
  host.setAttr(h.el, "aria-description", a?.description ?? null);
  host.setAttr(h.el, "aria-labelledby", a?.labelledBy ?? null);
  host.setAttr(h.el, "aria-describedby", a?.describedBy ?? null);
  host.setAttr(h.el, "aria-live", a?.live ?? null);
  host.setAttr(h.el, "aria-level", typeof a?.level === "number" ? String(a.level) : null);
  host.setAttr(h.el, "aria-expanded", typeof a?.expanded === "boolean" ? String(a.expanded) : null);
  host.setAttr(h.el, "aria-controls", a?.controls ?? null);
  host.setAttr(h.el, "aria-current", a?.current ?? null);
  host.setAttr(h.el, "aria-haspopup", a?.hasPopup ?? null);
  host.setAttr(h.el, "aria-invalid", typeof a?.invalid === "boolean" ? String(a.invalid) : null);
  host.setAttr(h.el, "aria-required", typeof a?.required === "boolean" ? String(a.required) : null);
  host.setAttr(h.el, "aria-errormessage", a?.errormessage ?? null);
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

function plainHydrate(ctx: KindCtx, el: El): Handle | null {
  if (ctx.host.getAttr?.(el, "data-kind") !== ctx.node.kind) return null;
  return { el, container: el, parts: {} };
}

function textHydrate(ctx: KindCtx, el: El, className: string): Handle | null {
  if (ctx.host.getAttr?.(el, "data-kind") !== ctx.node.kind) return null;
  const text = ctx.host.query?.(el, "." + className) ?? null;
  if (!text) return null;
  return { el, container: el, parts: { text } };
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
    hydrate(ctx, el) {
      return defs.length === 0 ? plainHydrate(ctx, el) : null;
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

// ---------------------------------------------------------------- grid

const grid: Kind = {
  create({ host }) {
    const el = host.create("div");
    return { el, container: el, parts: {} };
  },
  hydrate: plainHydrate,
  update(ctx, h) {
    applyCommon(ctx, h, "nl-grid");
    const { host, node } = ctx;
    host.setStyle?.(h.el, "display", "grid");
    const map: Array<[string, string]> = [
      ["grid-template-columns", "columns"],
      ["grid-template-rows", "rows"],
      ["grid-template-areas", "areas"],
      ["grid-auto-flow", "auto_flow"],
      ["grid-auto-rows", "auto_rows"],
      ["grid-auto-columns", "auto_columns"],
    ];
    for (const [prop, field] of map) host.setStyle?.(h.el, prop, str(node, field) || null);
  },
};

// ---------------------------------------------------------------- 内容件

/**
 * 文本类 kind 的根元素还要接收 layout 子节点：文字放在内部 span 里，
 * 避免 setText(根) 的 textContent 赋值把已挂的子节点清空。
 */
function withTextPart(host: Host, el: El, partClass: string): Handle {
  const text = host.create("span");
  host.setClass(text, partClass);
  host.insert(el, text, null);
  return { el, container: el, parts: { text } };
}

const textKind: Kind = {
  create({ host }) {
    const el = host.create("span");
    return withTextPart(host, el, "nl-text__label");
  },
  hydrate(ctx, el) {
    return textHydrate(ctx, el, "nl-text__label");
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-text");
    ctx.host.setAttr(h.el, "data-variant", str(ctx.node, "kind", "body"));
    ctx.host.setText(h.parts.text!, str(ctx.node, "text"));
  },
};

const button: Kind = {
  create({ host }) {
    const el = host.create("button");
    host.setAttr(el, "type", "button");
    return withTextPart(host, el, "nl-button__label");
  },
  hydrate(ctx, el) {
    return textHydrate(ctx, el, "nl-button__label");
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-button");
    ctx.host.setAttr(h.el, "data-variant", str(ctx.node, "variant", "default"));
    ctx.host.setText(h.parts.text!, str(ctx.node, "text"));
    setDisabled(ctx.host, h.el, Boolean(val(ctx.node, "disabled")));
  },
};

const input: Kind = {
  create({ host }) {
    const el = host.create("input");
    host.setAttr(el, "type", "text");
    return { el, container: el, parts: {} };
  },
  hydrate: plainHydrate,
  update(ctx, h) {
    applyCommon(ctx, h, "nl-input");
    ctx.host.setAttr(h.el, "type", str(ctx.node, "type", "text") || "text");
    ctx.host.setAttr(h.el, "placeholder", str(ctx.node, "placeholder"));
    ctx.host.setAttr(h.el, "name", str(ctx.node, "name") || null);
    ctx.host.setAttr(h.el, "autocomplete", str(ctx.node, "autocomplete") || null);
    ctx.host.setAttr(h.el, "minlength", intAttr(val(ctx.node, "minlength")));
    ctx.host.setAttr(h.el, "maxlength", intAttr(val(ctx.node, "maxlength")));
    ctx.host.setAttr(h.el, "pattern", str(ctx.node, "pattern") || null);
    setFlag(ctx.host, h.el, "required", "required", Boolean(val(ctx.node, "required")));
    setFlag(ctx.host, h.el, "readOnly", "readonly", Boolean(val(ctx.node, "readonly")));
    setDisabled(ctx.host, h.el, Boolean(val(ctx.node, "disabled")));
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
    host.setAttr(h.el, "name", str(node, "name") || null);
    host.setAttr(h.el, "autocomplete", str(node, "autocomplete") || null);
    host.setAttr(h.el, "minlength", intAttr(val(node, "minlength")));
    host.setAttr(h.el, "maxlength", intAttr(val(node, "maxlength")));
    setFlag(host, h.el, "required", "required", Boolean(val(node, "required")));
    setFlag(host, h.el, "readOnly", "readonly", Boolean(val(node, "readonly")));
    setDisabled(host, h.el, Boolean(val(node, "disabled")));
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
    return { el, container: el, parts: { box, text, focusTarget: box } };
  },
  hydrate(ctx, el) {
    if (ctx.host.getAttr?.(el, "data-kind") !== ctx.node.kind) return null;
    const box = ctx.host.query?.(el, "input") ?? null;
    const text = ctx.host.query?.(el, ".nl-checkbox__label") ?? null;
    if (!box || !text) return null;
    return { el, container: el, parts: { box, text, focusTarget: box } };
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-checkbox");
    const { host, node } = ctx;
    const checked = Boolean(val(node, "checked"));
    host.setText(h.parts.text!, str(node, "label"));
    setDisabled(host, h.parts.box!, Boolean(val(node, "disabled")));
    if (host.setProp) host.setProp(h.parts.box!, "checked", checked);
    else host.setAttr(h.parts.box!, "checked", checked ? "true" : null);
  },
};

interface SelectEntry {
  value: string;
  label: string;
  el: El;
}
const selectEntries = new WeakMap<object, SelectEntry[]>();

function reconcileOrder(host: Host, parent: El, desired: El[]): void {
  let cur = host.first(parent);
  let same = true;
  for (const el of desired) {
    if (cur !== el) {
      same = false;
      break;
    }
    cur = host.next(cur);
  }
  if (cur !== null) same = false;
  if (same) return;
  let ref: El | null = null;
  for (let i = desired.length - 1; i >= 0; i--) {
    host.insert(parent, desired[i]!, ref);
    ref = desired[i]!;
  }
}

const select: Kind = {
  create({ host }) {
    const el = host.create("select");
    return { el, container: el, parts: {} };
  },
  update(ctx, h) {
    applyCommon(ctx, h, "nl-select");
    const { host, node } = ctx;
    const options = parseOptions(val(node, "options"));
    host.setAttr(h.el, "name", str(node, "name") || null);
    host.setAttr(h.el, "autocomplete", str(node, "autocomplete") || null);
    setFlag(host, h.el, "required", "required", Boolean(val(node, "required")));
    setDisabled(host, h.el, Boolean(val(node, "disabled")));
    const prev = selectEntries.get(h.el as object) ?? [];
    const byValue = new Map(prev.map((entry) => [entry.value, entry]));
    const next = options.map((option) => {
      const label = option.label ?? option.value;
      const old = byValue.get(option.value);
      if (old) {
        if (old.label !== label) {
          old.label = label;
          host.setText(old.el, label);
        }
        return old;
      }
      const el = host.create("option");
      host.setAttr(el, "value", option.value);
      host.setText(el, label);
      return { value: option.value, label, el };
    });
    const desired = new Set(next.map((entry) => entry.el));
    for (const old of prev) if (!desired.has(old.el)) host.remove(h.el, old.el);
    reconcileOrder(
      host,
      h.el,
      next.map((entry) => entry.el),
    );
    selectEntries.set(h.el as object, next);
    const v = str(node, "value");
    if (host.readValue?.(h.el) !== v) {
      if (host.setProp) host.setProp(h.el, "value", v);
      else host.setAttr(h.el, "value", v);
    }
  },
};

// ---------------------------------------------------------------- 内容与表单（第一批）

/** 只允许导航类 scheme；`javascript:` / `data:` 这类不写进 href，样式上标出来 */
const SAFE_SCHEMES = new Set(["http", "https", "mailto", "tel"]);
function safeHref(raw: string): { href: string | null; ok: boolean } {
  if (!raw) return { href: null, ok: true };
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(raw)?.[1]?.toLowerCase();
  if (!scheme || SAFE_SCHEMES.has(scheme)) return { href: raw, ok: true };
  return { href: null, ok: false };
}

const image: Kind = {
  create({ host }) {
    const el = host.create("img");
    host.setAttr(el, "loading", "lazy");
    host.setAttr(el, "decoding", "async");
    return { el, container: el, parts: {} };
  },
  hydrate: plainHydrate,
  update(ctx, h) {
    const { host, node } = ctx;
    applyCommon(ctx, h, "nl-image");
    // 加载提示必须先于 src 写入：浏览器据此决定是否立即加载、按什么优先级与候选集加载。
    // loading/decoding 缺省或空串回落默认值；其余可空属性空串即清除。
    host.setAttr(h.el, "loading", str(node, "loading") || "lazy");
    host.setAttr(h.el, "decoding", str(node, "decoding") || "async");
    const fetchPriority = str(node, "fetch_priority");
    host.setAttr(h.el, "fetchpriority", fetchPriority || null);
    host.setAttr(h.el, "srcset", str(node, "srcset") || null);
    host.setAttr(h.el, "sizes", str(node, "sizes") || null);
    const width = val(node, "width");
    const height = val(node, "height");
    host.setAttr(h.el, "width", typeof width === "number" && Number.isFinite(width) ? String(width) : null);
    host.setAttr(
      h.el,
      "height",
      typeof height === "number" && Number.isFinite(height) ? String(height) : null,
    );
    const src = str(node, "src");
    // 空 src 不能写：浏览器会把当前页当成图片再请求一次
    host.setAttr(h.el, "src", src || null);
    // alt 始终写；空字符串表示装饰图
    host.setAttr(h.el, "alt", str(node, "alt"));
    host.setAttr(h.el, "data-fit", str(node, "fit", "cover"));
  },
};

const link: Kind = {
  create({ host }) {
    const el = host.create("a");
    return withTextPart(host, el, "nl-link__label");
  },
  hydrate(ctx, el) {
    return textHydrate(ctx, el, "nl-link__label");
  },
  update(ctx, h) {
    const { host, node } = ctx;
    applyCommon(ctx, h, "nl-link");
    const href = safeHref(str(node, "href"));
    host.setAttr(h.el, "href", href.href);
    host.setAttr(h.el, "data-href-invalid", href.ok ? null : "true");
    const external = Boolean(val(node, "external"));
    host.setAttr(h.el, "target", external ? "_blank" : null);
    host.setAttr(h.el, "rel", external ? "noopener noreferrer" : null);
    host.setText(h.parts.text!, str(node, "text"));
  },
};

interface RadioEntry {
  value: string;
  label: string;
  wrap: El;
  input: El;
  text: El;
}
const radioEntries = new WeakMap<object, RadioEntry[]>();

const radio: Kind = {
  create({ host }) {
    const el = host.create("fieldset");
    const legend = host.create("legend");
    host.setClass(legend, "nl-radio__legend");
    const options = host.create("div");
    host.setClass(options, "nl-radio__options");
    host.insert(el, legend, null);
    host.insert(el, options, null);
    return { el, container: options, parts: { legend, options } };
  },
  update(ctx, h) {
    const { host, node } = ctx;
    applyCommon(ctx, h, "nl-radio");
    const label = str(node, "label");
    host.setText(h.parts.legend!, label);
    host.setAttr(h.parts.legend!, "hidden", label ? null : "true");
    const options = parseOptions(val(node, "options"));
    const value = str(node, "value");
    const disabled = Boolean(val(node, "disabled"));
    const prev = radioEntries.get(h.el as object) ?? [];
    const byValue = new Map(prev.map((entry) => [entry.value, entry]));
    const next = options.map((option) => {
      const optionLabel = option.label ?? option.value;
      let entry = byValue.get(option.value);
      if (!entry) {
        const wrap = host.create("label");
        host.setClass(wrap, "nl-radio__option");
        const input = host.create("input");
        host.setAttr(input, "type", "radio");
        host.setAttr(input, "name", node.id);
        host.setAttr(input, "value", option.value);
        const text = host.create("span");
        host.setClass(text, "nl-radio__label");
        host.setText(text, optionLabel);
        host.insert(wrap, input, null);
        host.insert(wrap, text, null);
        entry = { value: option.value, label: optionLabel, wrap, input, text };
      } else if (entry.label !== optionLabel) {
        entry.label = optionLabel;
        host.setText(entry.text, optionLabel);
      }
      setDisabled(host, entry.input, disabled);
      if (host.setProp) host.setProp(entry.input, "checked", option.value === value);
      else host.setAttr(entry.input, "checked", option.value === value ? "true" : null);
      return entry;
    });
    const desired = new Set(next.map((entry) => entry.wrap));
    for (const old of prev) if (!desired.has(old.wrap)) host.remove(h.parts.options!, old.wrap);
    reconcileOrder(
      host,
      h.parts.options!,
      next.map((entry) => entry.wrap),
    );
    radioEntries.set(h.el as object, next);
    h.parts.focusTarget = (next.find((entry) => entry.value === value) ?? next[0])?.input ?? h.el;
  },
};

const spinner: Kind = {
  create({ host }) {
    const el = host.create("span");
    const dot = host.create("span");
    host.setClass(dot, "nl-spinner__dot");
    host.setAttr(dot, "aria-hidden", "true");
    const text = host.create("span");
    host.setClass(text, "nl-spinner__label");
    host.insert(el, dot, null);
    host.insert(el, text, null);
    return { el, container: el, parts: { dot, text } };
  },
  hydrate(ctx, el) {
    if (ctx.host.getAttr?.(el, "data-kind") !== ctx.node.kind) return null;
    const dot = ctx.host.query?.(el, ".nl-spinner__dot") ?? null;
    const text = ctx.host.query?.(el, ".nl-spinner__label") ?? null;
    if (!dot || !text) return null;
    return { el, container: el, parts: { dot, text } };
  },
  update(ctx, h) {
    const { host, node } = ctx;
    applyCommon(ctx, h, "nl-spinner");
    if (!node.a11y?.role) host.setAttr(h.el, "role", "status");
    if (!node.a11y?.live) host.setAttr(h.el, "aria-live", "polite");
    host.setText(h.parts.text!, str(node, "label"));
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
  hydrate: plainHydrate,
  update(ctx, h) {
    const { host, node } = ctx;
    applyCommon(ctx, h, "nl-modal");
    // a11y.role 优先；没写就按对话框给角色
    if (!node.a11y?.role) host.setAttr(h.el, "role", "dialog");
    host.setAttr(h.el, "aria-modal", "true");

    const open = Boolean(val(node, "open"));
    const was = modalOpen.get(h.el as object) ?? false;
    const connected = host.isConnected?.(h.el) ?? true;
    if (open && !was && connected) {
      host.enterModal?.(h.el);
      modalOpen.set(h.el as object, true);
    } else if (!open && was) {
      host.exitModal?.(h.el);
      modalOpen.set(h.el as object, false);
    }
  },
  mounted(ctx, h) {
    if (!val(ctx.node, "open") || modalOpen.get(h.el as object)) return;
    ctx.host.enterModal?.(h.el);
    modalOpen.set(h.el as object, true);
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
  hydrate: plainHydrate,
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
    return withTextPart(host, el, "nl-tab__label");
  },
  hydrate(ctx, el) {
    return textHydrate(ctx, el, "nl-tab__label");
  },
  update(ctx, h) {
    const { host, node } = ctx;
    applyCommon(ctx, h, "nl-tab");
    if (!node.a11y?.role) host.setAttr(h.el, "role", "tab");
    host.setText(h.parts.text!, str(node, "label"));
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
  mounted?(ctx: KindCtx, h: Handle): void;
  destroy?(ctx: KindCtx, h: Handle): void;
  hydrate?(ctx: KindCtx, el: El): Handle | null;
}

/**
 * 第三方 kind 的公开入口：自动补公共属性、settings 校验表、boolean data-* 和 destroy。
 * 自定义 create 只在需要多分区结构时提供；默认创建一个 tag 根元素。
 */
export function defineKind(def: KindDefinition): Kind {
  if (!def.name) throw new Error("kind 必须有 name");
  return {
    ...(def.fields ? { fields: def.fields } : {}),
    ...(def.destroy ? { destroy: def.destroy } : {}),
    ...(def.mounted ? { mounted: def.mounted } : {}),
    ...(def.hydrate ? { hydrate: def.hydrate } : {}),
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
  grid,
  list: box("div", "nl-list"),
  text: textKind,
  button,
  input,
  textarea,
  checkbox,
  select,
  image,
  link,
  radio,
  spinner,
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
