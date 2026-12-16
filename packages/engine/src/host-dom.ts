import type { El, Host } from "./host.js";
import type { Engine } from "./engine.js";
import { EVENT_TYPES, type EventPayload } from "@hanyang06/protocol";

/** 浏览器里的输出端口。整个引擎里唯一碰 DOM 的地方。 */
export class DomHost implements Host {
  /** 从装载到现在一共创建了多少个元素（demo/调试用） */
  created = 0;
  /** 正在输入法合成的元素 */
  private composing = new WeakSet<Element>();
  /** 打开中的模态：记住原来的焦点 + 键盘拦截器 */
  private traps = new Map<Element, { previous: Element | null; onKey: (ev: KeyboardEvent) => void }>();
  /** 同时打开的模态，栈顶拿焦点陷阱 */
  private trapStack: Element[] = [];
  /** 被宿主设为 inert 的背景元素，退出时恢复原状态 */
  private inerted: Array<{ el: Element; had: boolean; value: string | null }> = [];
  /** 第一个 modal 打开前的 inline overflow，最后一个关闭时恢复 */
  private scrollLock: { html: string; body: string } | null = null;

  enterModal(el: El): void {
    const root = el as HTMLElement;
    if (this.traps.has(root)) return;
    const previous = document.activeElement;
    const onKey = (ev: KeyboardEvent): void => {
      if (this.trapStack[this.trapStack.length - 1] !== root) return;
      if (ev.key !== "Tab") return;
      const items = focusables(root);
      if (items.length === 0) {
        ev.preventDefault();
        root.focus();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (ev.shiftKey && (active === first || !root.contains(active))) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && (active === last || !root.contains(active))) {
        ev.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    this.traps.set(root, { previous, onKey });
    this.trapStack.push(root);
    this.isolateModalBackground();
    (focusables(root)[0] ?? root).focus();
  }

  exitModal(el: El): void {
    const root = el as HTMLElement;
    const state = this.traps.get(root);
    if (!state) return;
    const wasTop = this.trapStack[this.trapStack.length - 1] === root;
    document.removeEventListener("keydown", state.onKey, true);
    this.traps.delete(root);
    this.trapStack = this.trapStack.filter((trap) => trap !== root);
    this.isolateModalBackground();
    if (wasTop && state.previous instanceof HTMLElement && state.previous.isConnected) state.previous.focus();
  }

  private restoreModalInert(): void {
    for (const { el, had, value } of this.inerted) {
      if (had) el.setAttribute("inert", value ?? "");
      else el.removeAttribute("inert");
    }
    this.inerted = [];
  }

  /** 顶层 modal 路径外的兄弟都 inert，html/body 锁滚动；栈变化时按栈顶重算。 */
  private isolateModalBackground(): void {
    this.restoreModalInert();
    const top = this.trapStack[this.trapStack.length - 1];
    if (!top) {
      if (this.scrollLock) {
        document.documentElement.style.overflow = this.scrollLock.html;
        document.body.style.overflow = this.scrollLock.body;
        this.scrollLock = null;
      }
      return;
    }
    if (!this.scrollLock) {
      this.scrollLock = {
        html: document.documentElement.style.overflow,
        body: document.body.style.overflow,
      };
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
    }
    let node: Element | null = top;
    while (node && node !== document.body) {
      const parent: HTMLElement | null = node.parentElement;
      if (!parent) break;
      for (const sibling of Array.from(parent.children) as Element[]) {
        if (sibling === node) continue;
        const had = sibling.hasAttribute("inert");
        const value = sibling.getAttribute("inert");
        if (!had) sibling.setAttribute("inert", "");
        this.inerted.push({ el: sibling, had, value });
      }
      node = parent;
    }
  }

  /** 由 bindEvents 在 compositionstart/end 时调用 */
  markComposing(el: Element, on: boolean): void {
    if (on) this.composing.add(el);
    else this.composing.delete(el);
  }

  claim(root: El, id: string): El | null {
    const walk = (el: Element): Element | null => {
      for (const child of Array.from(el.children)) {
        if (child.getAttribute("data-nl-id") === id) return child;
        const found = walk(child);
        if (found) return found;
      }
      return null;
    };
    return walk(root as Element);
  }
  getAttr(el: El, name: string): string | null {
    return (el as Element).getAttribute(name);
  }
  query(root: El, selector: string): El | null {
    return (root as Element).querySelector(selector);
  }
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
  setStyle(el: El, name: string, value: string | null): void {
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
  first(el: El): El | null {
    return (el as Element).firstElementChild;
  }
  next(el: El): El | null {
    return (el as Element).nextElementSibling;
  }
  activeElement(): El | null {
    return document.activeElement;
  }
  focus(el: El): void {
    (el as HTMLElement).focus();
  }
  isComposing(el: El): boolean {
    return this.composing.has(el as Element);
  }
  size(el: El): { width: number; height: number } {
    const r = (el as Element).getBoundingClientRect();
    return { width: r.width, height: r.height };
  }
  scrollOf(el: El): { x: number; y: number } {
    const e = el as HTMLElement;
    return { x: e.scrollLeft, y: e.scrollTop };
  }
  setScroll(el: El, x: number, y: number): void {
    const e = el as HTMLElement;
    e.scrollLeft = x;
    e.scrollTop = y;
  }
  clear(el: El): void {
    (el as HTMLElement).replaceChildren();
  }
  destroy(el: El): void {
    const e = el as HTMLElement;
    e.remove();
  }
  setProp(el: El, name: string, value: string | boolean | null): void {
    const e = el as unknown as Record<string, unknown>;
    e[name] = value;
  }
  readValue(el: El): string | null {
    const e = el as HTMLInputElement;
    return typeof e.value === "string" ? e.value : null;
  }
  isConnected(el: El): boolean {
    return el instanceof Node && el.isConnected;
  }
  contains(root: El, target: El): boolean {
    return root instanceof Node && target instanceof Node && root.contains(target);
  }
}

/** 事件委托：从点到的元素往上找 data-nl-id，再把动作交回引擎 */
export function bindEvents(root: El, engine: Engine, host?: DomHost): void {
  const container = root as HTMLElement;

  const findId = (target: EventTarget | null): string | null => {
    const el = target as Element | null;
    const hit = el?.closest?.("[data-nl-id]") as HTMLElement | null;
    return hit?.getAttribute("data-nl-id") ?? null;
  };

  const valueOf = (ev: Event): string | undefined => {
    if (ev instanceof KeyboardEvent) return ev.key;
    const t = ev.target as HTMLInputElement | null;
    return typeof t?.value === "string" ? t.value : undefined;
  };

  const payloadOf = (ev: Event): EventPayload | undefined => {
    const payload: EventPayload = {};
    let any = false;
    if (typeof KeyboardEvent !== "undefined" && ev instanceof KeyboardEvent) {
      payload.key = ev.key;
      payload.code = ev.code;
      payload.repeat = ev.repeat;
      payload.isComposing = ev.isComposing;
      any = true;
    }
    if (typeof MouseEvent !== "undefined" && ev instanceof MouseEvent) {
      payload.clientX = ev.clientX;
      payload.clientY = ev.clientY;
      payload.button = ev.button;
      payload.buttons = ev.buttons;
      any = true;
    }
    if (typeof PointerEvent !== "undefined" && ev instanceof PointerEvent) {
      payload.pointerType = ev.pointerType;
      any = true;
    }
    // 有 relatedTarget 的事件（focusin/focusout、mouseenter/mouseleave、pointerenter/pointerleave 等）：
    // 只有 relatedTarget 也在本宿主容器内、且能映射到树节点时才上报 id。
    const related = (ev as Event & { relatedTarget?: EventTarget | null }).relatedTarget;
    const relatedId = related instanceof Node && container.contains(related) ? findId(related) : null;
    if (relatedId) {
      payload.relatedTargetId = relatedId;
      any = true;
    }
    if (typeof WheelEvent !== "undefined" && ev instanceof WheelEvent) {
      payload.deltaX = ev.deltaX;
      payload.deltaY = ev.deltaY;
      any = true;
    }
    if (typeof KeyboardEvent !== "undefined" && (ev instanceof KeyboardEvent || ev instanceof MouseEvent)) {
      payload.altKey = ev.altKey;
      payload.ctrlKey = ev.ctrlKey;
      payload.metaKey = ev.metaKey;
      payload.shiftKey = ev.shiftKey;
      any = true;
    }
    const target = ev.target;
    if (ev.type === "input" || ev.type === "change") {
      if (target instanceof HTMLInputElement) {
        payload.value = target.value;
        if (target.type === "checkbox" || target.type === "radio") payload.checked = target.checked;
        any = true;
      } else if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
        payload.value = target.value;
        any = true;
      }
    }
    if (
      typeof CompositionEvent !== "undefined" &&
      ev instanceof CompositionEvent &&
      ev.type.startsWith("composition")
    ) {
      if (ev.data !== null) payload.data = ev.data;
      any = true;
    }
    if (ev.type === "scroll" && target instanceof HTMLElement) {
      payload.scrollTop = target.scrollTop;
      payload.scrollLeft = target.scrollLeft;
      any = true;
    }
    if (typeof TransitionEvent !== "undefined" && ev instanceof TransitionEvent) {
      payload.propertyName = ev.propertyName;
      payload.elapsedTime = ev.elapsedTime;
      any = true;
    }
    if (typeof AnimationEvent !== "undefined" && ev instanceof AnimationEvent) {
      payload.animationName = ev.animationName;
      payload.elapsedTime = ev.elapsedTime;
      any = true;
    }
    return any ? payload : undefined;
  };

  const captureTypes = new Set<string>([
    "mouseenter",
    "mouseleave",
    "pointerenter",
    "pointerleave",
    "scroll",
    "load",
    "error",
  ]);
  for (const type of EVENT_TYPES) {
    // 不冒泡的事件（enter/leave、scroll、资源 load/error）只能靠捕获阶段拿到
    const capture = captureTypes.has(type);
    container.addEventListener(
      type,
      (ev) => {
        const id = findId(ev.target);
        if (id && engine.dispatch(id, type, valueOf(ev), payloadOf(ev))) ev.preventDefault();
      },
      capture,
    );
  }

  // 输入法：合成期间不能覆盖 value，否则拼音候选框会被打断
  if (host) {
    container.addEventListener(
      "compositionstart",
      (ev) => {
        if (ev.target instanceof Element) host.markComposing(ev.target, true);
      },
      true,
    );
    container.addEventListener(
      "compositionend",
      (ev) => {
        if (ev.target instanceof Element) host.markComposing(ev.target, false);
      },
      true,
    );
  }

  // 几何回流：滚动时把位置报给引擎（被动监听，不阻塞滚动）
  // scroll 不冒泡，所以用捕获阶段
  container.addEventListener(
    "scroll",
    (ev) => {
      const id = findId(ev.target);
      if (id) engine.reportGeometry(id);
    },
    { capture: true, passive: true },
  );
}

/** 窗口/容器大小变化时，把所有滚动节点重新报一遍几何 */
export function observeResize(root: El, engine: Engine): () => void {
  if (typeof ResizeObserver === "undefined") return () => {};
  const ro = new ResizeObserver(() => engine.reportAllGeometry());
  ro.observe(root as Element);
  return () => ro.disconnect();
}

export interface ViewportSize {
  width: number;
  height: number;
  dpr: number;
}

/** 读当前视口。只在浏览器适配器里碰 window。 */
export function readViewport(): ViewportSize {
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: window.devicePixelRatio || 1,
  };
}

/**
 * 视口变化回流：窗口 resize（含浏览器缩放）与 visualViewport resize 都算，
 * 一帧内合并，默认先立刻报一次。返回取消函数。
 * 远程驱动时如果通道还没 OPEN，用 `immediate: false`，等收到 version 再手动报。
 */
export function observeViewport(engine: Engine, opts: { immediate?: boolean } = {}): () => void {
  let raf = 0;
  const report = (): void => {
    raf = 0;
    engine.reportViewport(readViewport());
  };
  const schedule = (): void => {
    if (raf) return;
    raf = requestAnimationFrame(report);
  };
  window.addEventListener("resize", schedule, { passive: true });
  window.visualViewport?.addEventListener("resize", schedule, { passive: true });
  if (opts.immediate !== false) report();
  return () => {
    window.removeEventListener("resize", schedule);
    window.visualViewport?.removeEventListener("resize", schedule);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };
}

/** 模态里可以拿焦点的元素，按文档顺序 */
function focusables(root: HTMLElement): HTMLElement[] {
  const selector =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return [...root.querySelectorAll<HTMLElement>(selector)].filter((el) => el.getClientRects().length > 0);
}
