import type { El, Host } from "./host.js";
import type { Engine } from "./engine.js";

/** 浏览器里的输出端口。整个引擎里唯一碰 DOM 的地方。 */
export class DomHost implements Host {
  /** 从装载到现在一共创建了多少个元素（demo/调试用） */
  created = 0;

  create(tag: string): El {
    this.created++;
    return document.createElement(tag);
  }
  setText(el: El, text: string): void {
    (el as HTMLElement).textContent = text;
  }
  setAttr(el: El, name: string, value: string | null): void {
    const e = el as HTMLElement;
    if (value === null) e.removeAttribute(name);
    else e.setAttribute(name, value);
  }
  setClass(el: El, value: string | null): void {
    const e = el as HTMLElement;
    if (value === null) e.removeAttribute("class");
    else e.className = value;
  }
  setVar(el: El, name: string, value: string | null): void {
    const e = el as HTMLElement;
    if (value === null) e.style.removeProperty(name);
    else e.style.setProperty(name, value);
  }
  insert(parent: El, child: El, before: El | null): void {
    (parent as HTMLElement).insertBefore(child as Node, before as Node | null);
  }
  remove(parent: El, child: El): void {
    const p = parent as HTMLElement;
    const c = child as Node;
    if (c.parentNode === p) p.removeChild(c);
  }
  next(el: El): El | null {
    return (el as Element).nextElementSibling;
  }
  clear(el: El): void {
    (el as HTMLElement).replaceChildren();
  }
  destroy(el: El): void {
    const e = el as HTMLElement;
    e.remove();
  }
  readValue(el: El): string | null {
    const e = el as HTMLInputElement;
    return typeof e.value === "string" ? e.value : null;
  }
}

/** 事件委托：从点到的元素往上找 data-nl-id，再把动作交回引擎 */
export function bindEvents(root: El, engine: Engine): void {
  const container = root as HTMLElement;

  container.addEventListener("click", (ev) => {
    const target = ev.target as Element | null;
    const hit = target?.closest("[data-nl-id]") as HTMLElement | null;
    if (!hit) return;
    const id = hit.getAttribute("data-nl-id");
    if (id) engine.dispatch(id, "click");
  });

  container.addEventListener("input", (ev) => {
    const target = ev.target as HTMLInputElement | null;
    const hit = target?.closest("[data-nl-id]") as HTMLElement | null;
    if (!hit) return;
    const id = hit.getAttribute("data-nl-id");
    if (id) engine.dispatch(id, "input", target?.value);
  });
}
