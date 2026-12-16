import type { El, Host } from "../src/host.ts";

export interface FakeEl {
  tag: string;
  attrs: Map<string, string>;
  vars: Map<string, string>;
  styles: Map<string, string>;
  props: Map<string, unknown>;
  className: string | null;
  text: string;
  children: FakeEl[];
  parent: FakeEl | null;
  scroll: { x: number; y: number };
  size: { w: number; h: number };
}

export class FakeHost implements Host {
  created = 0;
  /** insert 的次数：用来验重排是不是最少移动 */
  inserts = 0;
  claim(root: El, id: string): El | null {
    const walk = (el: FakeEl): FakeEl | null => {
      for (const child of el.children) {
        if (child.attrs.get("data-nl-id") === id) return child;
        const found = walk(child);
        if (found) return found;
      }
      return null;
    };
    return walk(root as FakeEl);
  }
  getAttr(el: El, name: string): string | null {
    return (el as FakeEl).attrs.get(name) ?? null;
  }
  query(root: El, selector: string): El | null {
    const match = /^([a-z][a-z0-9-]*)?((?:\.[A-Za-z0-9_-]+)*)$/.exec(selector);
    if (!match) throw new Error("FakeHost.query 暂不支持选择器：" + selector);
    const tag = match[1];
    const classes = match[2] ? match[2].split(".").filter(Boolean) : [];
    const walk = (el: FakeEl): FakeEl | null => {
      for (const child of el.children) {
        const childClasses = (child.className ?? "").split(/\s+/).filter(Boolean);
        if ((!tag || child.tag === tag) && classes.every((cls) => childClasses.includes(cls))) {
          return child;
        }
        const found = walk(child);
        if (found) return found;
      }
      return null;
    };
    return walk(root as FakeEl);
  }
  create(tag: string): El {
    this.created++;
    const el: FakeEl = {
      tag,
      attrs: new Map(),
      vars: new Map(),
      styles: new Map(),
      props: new Map(),
      className: null,
      text: "",
      children: [],
      parent: null,
      scroll: { x: 0, y: 0 },
      size: { w: 0, h: 0 },
    };
    return el;
  }
  setText(el: El, text: string): void {
    const e = el as FakeEl;
    // 与真实 DOM 的 textContent 赋值一致：替换所有子节点，只留下这段文字。
    for (const child of e.children) child.parent = null;
    e.children = [];
    e.text = text;
  }
  setAttr(el: El, name: string, value: string | null): void {
    const e = el as FakeEl;
    if (value === null) e.attrs.delete(name);
    else e.attrs.set(name, value);
  }
  setClass(el: El, value: string | null): void {
    (el as FakeEl).className = value;
  }
  setVar(el: El, name: string, value: string | null): void {
    const e = el as FakeEl;
    if (value === null) e.vars.delete(name);
    else e.vars.set(name, value);
  }
  setStyle(el: El, name: string, value: string | null): void {
    const e = el as FakeEl;
    if (value === null) e.styles.delete(name);
    else e.styles.set(name, value);
  }
  insert(parent: El, child: El, before: El | null): void {
    this.inserts++;
    const p = parent as FakeEl;
    const c = child as FakeEl;
    if (c.parent) {
      const i = c.parent.children.indexOf(c);
      if (i >= 0) c.parent.children.splice(i, 1);
    }
    const at = before ? p.children.indexOf(before as FakeEl) : -1;
    if (at >= 0) p.children.splice(at, 0, c);
    else p.children.push(c);
    c.parent = p;
  }
  remove(parent: El, child: El): void {
    const p = parent as FakeEl;
    const c = child as FakeEl;
    const i = p.children.indexOf(c);
    if (i >= 0) p.children.splice(i, 1);
    if (c.parent === p) c.parent = null;
  }
  first(el: El): El | null {
    return (el as FakeEl).children[0] ?? null;
  }
  focused: El | null = null;
  activeElement(): El | null {
    return this.focused;
  }
  focus(el: El): void {
    this.focused = el;
  }
  scrollOf(el: El): { x: number; y: number } {
    return { ...(el as FakeEl).scroll };
  }
  setScroll(el: El, x: number, y: number): void {
    (el as FakeEl).scroll = { x, y };
  }
  isComposing(el: El): boolean {
    return this.composing.has(el as FakeEl);
  }
  contains(root: El, target: El): boolean {
    let cur = target as FakeEl | null;
    while (cur) {
      if (cur === (root as FakeEl)) return true;
      cur = cur.parent;
    }
    return false;
  }
  isConnected(el: El): boolean {
    return (el as FakeEl).parent !== null;
  }
  size(el: El): { width: number; height: number } {
    const e = el as FakeEl;
    return { width: e.size.w, height: e.size.h };
  }
  composing = new WeakSet<FakeEl>();
  /** 测试用：记录模态的开合调用 */
  modalEntered: El[] = [];
  modalExited: El[] = [];
  enterModal(el: El): void {
    this.modalEntered.push(el);
  }
  exitModal(el: El): void {
    this.modalExited.push(el);
  }
  /** 测试用：进入/退出输入法合成 */
  compose(el: El, on: boolean): void {
    if (on) this.composing.add(el as FakeEl);
    else this.composing.delete(el as FakeEl);
  }
  setProp(el: El, name: string, value: string | boolean | null): void {
    (el as FakeEl).props.set(name, value);
  }
  readValue(el: El): string | null {
    const v = (el as FakeEl).props.get("value");
    return typeof v === "string" ? v : null;
  }
  next(el: El): El | null {
    const e = el as FakeEl;
    const p = e.parent;
    if (!p) return null;
    return p.children[p.children.indexOf(e) + 1] ?? null;
  }
  clear(el: El): void {
    (el as FakeEl).children = [];
  }
  destroy(el: El): void {
    const e = el as FakeEl;
    if (e.parent) {
      const i = e.parent.children.indexOf(e);
      if (i >= 0) e.parent.children.splice(i, 1);
      e.parent = null;
    }
  }
}

export function byId(root: FakeEl, id: string): FakeEl | undefined {
  const hit = (el: FakeEl): FakeEl | undefined => {
    if (el.attrs.get("data-nl-id") === id) return el;
    for (const c of el.children) {
      const r = hit(c);
      if (r) return r;
    }
    return undefined;
  };
  return hit(root);
}

export function count(root: FakeEl): number {
  let n = 1;
  for (const c of root.children) n += count(c);
  return n;
}

export function texts(root: FakeEl): string[] {
  const out: string[] = [];
  const walk = (el: FakeEl) => {
    if (el.text) out.push(el.text);
    for (const c of el.children) walk(c);
  };
  walk(root);
  return out;
}

/** 等价于 DOM 的 textContent：自身文字加子树文字，按文档顺序拼接。 */
export function textContent(root: FakeEl): string {
  let out = "";
  const stack: FakeEl[] = [root];
  while (stack.length > 0) {
    const el = stack.pop()!;
    out += el.text;
    for (let i = el.children.length - 1; i >= 0; i--) stack.push(el.children[i]!);
  }
  return out;
}
