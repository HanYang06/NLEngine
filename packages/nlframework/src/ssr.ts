/**
 * SSR / 预渲染适配器：用同一个 Engine 与一个服务端 Host 产生输出结构，
 * 再在响应边界把这份结构序列化成 HTML。这里不是第二套渲染器，也不做 hydration。
 */
import { Engine, type Host, type Id, type Kind, type TreeDocument } from "@hanyang06/engine";

interface ServerElement {
  tag: string;
  attrs: Map<string, string>;
  vars: Map<string, string>;
  styles: Map<string, string>;
  props: Map<string, unknown>;
  children: ServerElement[];
  text: string;
  parent: ServerElement | null;
}

const TAG_NAME = /^[A-Za-z][A-Za-z0-9:-]*$/;
const VOID_ELEMENTS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);
/** 这些 property 是静态表单语义，序列化成布尔 attribute；value / checked 等活状态不进 HTML。 */
const BOOLEAN_PROPS: Record<string, string> = {
  disabled: "disabled",
  required: "required",
  readOnly: "readonly",
};

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function serializeElement(node: ServerElement): string {
  const attrs = new Map(node.attrs);
  const declarations: string[] = [];
  for (const [name, value] of node.vars) declarations.push(name + ": " + value);
  for (const [name, value] of node.styles) declarations.push(name + ": " + value);
  if (declarations.length > 0) {
    const previous = attrs.get("style")?.trim();
    attrs.set("style", (previous ? previous.replace(/;?\s*$/, "; ") : "") + declarations.join("; "));
  }
  for (const [prop, attr] of Object.entries(BOOLEAN_PROPS)) {
    if (node.props.get(prop) === true && !attrs.has(attr)) attrs.set(attr, "");
  }
  // input 的初始活值要进 HTML，hydration 才能在不调用 update 的情况下保留用户脚本前输入。
  if (node.tag === "input") {
    const initialValue = node.props.get("value");
    if (typeof initialValue === "string" && !attrs.has("value")) attrs.set("value", initialValue);
    if (node.props.get("checked") === true && !attrs.has("checked")) attrs.set("checked", "");
  }
  let out = "<" + node.tag;
  for (const [name, value] of attrs) out += " " + name + '="' + escapeHtml(value) + '"';
  out += ">";
  if (VOID_ELEMENTS.has(node.tag)) return out;
  out += escapeHtml(node.text);
  for (const child of node.children) out += serializeElement(child);
  out += "</" + node.tag + ">";
  return out;
}

/** 服务端 Host：输出一棵纯数据结构树；没有布局、焦点、事件或浏览器全局。 */
export class ServerHost implements Host {
  create(tag: string): unknown {
    if (!TAG_NAME.test(tag)) throw new Error("ServerHost 不接受非法标签名：" + tag);
    const el: ServerElement = {
      tag,
      attrs: new Map(),
      vars: new Map(),
      styles: new Map(),
      props: new Map(),
      children: [],
      text: "",
      parent: null,
    };
    return el;
  }
  setText(el: unknown, text: string): void {
    const n = el as ServerElement;
    for (const child of n.children) child.parent = null;
    n.children = [];
    n.text = text;
  }
  setAttr(el: unknown, name: string, value: string | null): void {
    const n = el as ServerElement;
    if (value === null) n.attrs.delete(name);
    else n.attrs.set(name, value);
  }
  setClass(el: unknown, value: string | null): void {
    const n = el as ServerElement;
    if (value === null) n.attrs.delete("class");
    else n.attrs.set("class", value);
  }
  setVar(el: unknown, name: string, value: string | null): void {
    const n = el as ServerElement;
    if (value === null) n.vars.delete(name);
    else n.vars.set(name, value);
  }
  setStyle(el: unknown, name: string, value: string | null): void {
    const n = el as ServerElement;
    if (value === null) n.styles.delete(name);
    else n.styles.set(name, value);
  }
  insert(parent: unknown, child: unknown, before: unknown | null): void {
    const p = parent as ServerElement;
    const c = child as ServerElement;
    if (c.parent) {
      const index = c.parent.children.indexOf(c);
      if (index >= 0) c.parent.children.splice(index, 1);
    }
    const at = before ? p.children.indexOf(before as ServerElement) : -1;
    if (at >= 0) p.children.splice(at, 0, c);
    else p.children.push(c);
    c.parent = p;
  }
  remove(parent: unknown, child: unknown): void {
    const p = parent as ServerElement;
    const c = child as ServerElement;
    const index = p.children.indexOf(c);
    if (index >= 0) p.children.splice(index, 1);
    if (c.parent === p) c.parent = null;
  }
  first(el: unknown): unknown | null {
    return (el as ServerElement).children[0] ?? null;
  }
  next(el: unknown): unknown | null {
    const n = el as ServerElement;
    const parent = n.parent;
    if (!parent) return null;
    return parent.children[parent.children.indexOf(n) + 1] ?? null;
  }
  clear(el: unknown): void {
    const n = el as ServerElement;
    for (const child of n.children) child.parent = null;
    n.children = [];
  }
  destroy(el: unknown): void {
    const n = el as ServerElement;
    if (n.parent) this.remove(n.parent, el);
  }
  readValue(el: unknown): string | null {
    const value = (el as ServerElement).props.get("value");
    return typeof value === "string" ? value : null;
  }
  setProp(el: unknown, name: string, value: string | boolean | null): void {
    const n = el as ServerElement;
    if (value === null) n.props.delete(name);
    else n.props.set(name, value);
  }
  isConnected(el: unknown): boolean {
    return (el as ServerElement).parent !== null;
  }
  contains(root: unknown, target: unknown): boolean {
    let cur = target as ServerElement | null;
    while (cur) {
      if (cur === (root as ServerElement)) return true;
      cur = cur.parent;
    }
    return false;
  }
  activeElement(): null {
    return null;
  }
  focus(): void {}
  isComposing(): boolean {
    return false;
  }
  enterModal(): void {}
  exitModal(): void {}
  size(): { width: number; height: number } {
    return { width: 0, height: 0 };
  }
  scrollOf(): { x: number; y: number } {
    return { x: 0, y: 0 };
  }
  setScroll(): void {}

  /** 把一个 ServerHost 元素序列化为 HTML。 */
  serialize(el: unknown): string {
    return serializeElement(el as ServerElement);
  }
  /** 序列化容器的 children（不输出容器自己的标签），renderToHtml 用这个。 */
  serializeChildren(el: unknown): string {
    return (el as ServerElement).children.map(serializeElement).join("");
  }
}

export interface SsrOptions {
  /** 额外的 kind 定义（例如 basicKinds）；Engine 仍会并入 defaultKinds。 */
  kinds?: Record<string, Kind>;
  /** 集合实例的 id 出生器；做确定性静态输出时可以注入。 */
  newId?: () => Id;
}

export class SsrRenderError extends Error {
  readonly faults: readonly Error[];
  constructor(faults: Error[]) {
    super(
      "SSR 渲染产生 " +
        faults.length +
        " 个 fault：" +
        faults.map((fault) => fault.name + "：" + fault.message).join("；"),
    );
    this.name = "SsrRenderError";
    this.faults = faults;
  }
}

/** 用同一个 Engine 在服务端渲染一棵 TreeDocument，并返回其 HTML 片段（不含 <html>/<head>）。 */
export function renderToHtml(doc: TreeDocument, options: SsrOptions = {}): string {
  const host = new ServerHost();
  const container = host.create("div");
  const faults: Error[] = [];
  const engine = new Engine({
    host,
    container,
    ...(options.kinds ? { kinds: options.kinds } : {}),
    ...(options.newId ? { newId: options.newId } : {}),
    onFault: (fault) => faults.push(fault),
  });
  engine.install(doc);
  if (faults.length > 0) throw new SsrRenderError(faults);
  return host.serializeChildren(container);
}
