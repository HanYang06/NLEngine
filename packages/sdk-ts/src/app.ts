import type { ComponentDefinition } from "./component.js";
import { Handle } from "./handle.js";
import type { Sdk } from "./index.js";
import { Ui, createUi } from "./ui.js";

export interface ShellHandle extends Handle {
  outlet: Handle;
}

export type RouteHeadValue = string | ((params: Record<string, string>) => string | undefined);

/** 路由级文档头元数据；未写的字段回到绑定时的初始标题 / meta。 */
export interface PageHead {
  title?: RouteHeadValue;
  description?: RouteHeadValue;
  canonical?: RouteHeadValue;
  /** 其它 `<meta name="..." content="...">`；`description` 也可写在这里。 */
  meta?: Readonly<Record<string, RouteHeadValue>>;
}

export interface PageDefinition {
  readonly name: string;
  /** 可选的 URL 模式，例如 /users/:id；没有 path 的页面只能按 name 导航。 */
  readonly path?: string;
  readonly component?: ComponentDefinition;
  readonly load?: () => Promise<ComponentDefinition>;
  /** 文档头元数据；DOM 侧由 bindDocumentHead 应用到 document。 */
  readonly head?: PageHead;
}

export function definePage(def: PageDefinition): PageDefinition {
  if (!def.name) throw new Error("page 必须有 name");
  if (!def.component && !def.load) throw new Error("page 必须有 component 或 load");
  return def;
}

export interface RouteState {
  readonly page: PageDefinition;
  readonly params: Record<string, string>;
  /** 当前页面的内容子树（挂在页面槽下面） */
  readonly handle: Handle;
}

export interface RouteMatch {
  readonly page: PageDefinition;
  readonly params: Record<string, string>;
}

/** `goPath` / `start` 的导航结果。`matched` 只看 routes 是否命中，fallback 不算命中。 */
export type RouteResult =
  | {
      readonly matched: true;
      readonly usedFallback: false;
      readonly state: RouteState;
      readonly handle: Handle;
    }
  | {
      readonly matched: false;
      readonly usedFallback: true;
      readonly state: RouteState;
      readonly handle: Handle;
    }
  | { readonly matched: false; readonly usedFallback: false; readonly state: null; readonly handle: null };

/**
 * 位置：页面槽常驻在这里，换页只调引擎的 `activate`。
 * 槽和元素都由引擎收着，切回来是同一批元素，焦点与滚动也还在。
 */
export class Outlet {
  private _current: Handle | null = null;

  constructor(readonly handle: Handle) {}

  get current(): Handle | null {
    return this._current;
  }

  addSlot(slot: Handle): void {
    this.handle.add(slot);
  }

  activate(slot: Handle): void {
    this._current = slot;
  }
}

function matchPath(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split("/").filter(Boolean);
  const got = path.split("/").filter(Boolean);
  if (want.length !== got.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < want.length; i++) {
    const part = want[i]!;
    const value = got[i]!;
    if (part.startsWith(":")) params[part.slice(1)] = decodeURIComponent(value);
    else if (part !== value) return null;
  }
  return params;
}

function sameParams(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => a[key] === b[key]);
}

interface PageSlot {
  readonly page: PageDefinition;
  readonly slot: Handle;
  content: Handle | null;
  params: Record<string, string>;
}

export class Router {
  current: RouteState | null = null;
  private readonly pages: readonly PageDefinition[];
  private readonly definitions = new Map<PageDefinition, ComponentDefinition>();
  private readonly slots = new Map<PageDefinition, PageSlot>();
  private readonly listeners: Array<(state: RouteState | null) => void> = [];

  constructor(
    private readonly ui: Ui,
    private readonly outlet: Outlet,
    pages: readonly PageDefinition[],
    private readonly fallback?: PageDefinition,
  ) {
    this.pages = [...pages, ...(fallback && !pages.includes(fallback) ? [fallback] : [])];
  }

  /**
   * 建页面槽、挂到位置，然后一次性 mount。`active` 只决定先激活哪个页面槽，
   * 不会创建页面内容；要内容请接着 go / goPath / start。由 App 在构造时调用。
   */
  install(active?: PageDefinition): void {
    for (const page of this.pages) {
      const slot = this.ui.page({ title: page.name, route: page.path ?? "/" + page.name });
      this.outlet.addSlot(slot);
      this.slots.set(page, { page, slot, content: null, params: {} });
    }
    const first = active ?? this.pages[0];
    const slot = first ? this.slots.get(first)?.slot : undefined;
    this.ui.mount(slot ? { active: slot } : {});
  }

  /** 订阅路由变化；返回退订函数。 */
  onChange(cb: (state: RouteState | null) => void): () => void {
    this.listeners.push(cb);
    return () => {
      const index = this.listeners.indexOf(cb);
      if (index >= 0) this.listeners.splice(index, 1);
    };
  }

  async go(name: string, params: Record<string, string> = {}): Promise<Handle> {
    const page = this.pages.find((item) => item.name === name) ?? this.fallback;
    if (!page) throw new Error("没有这个页面：" + name);
    const entry = this.slots.get(page);
    if (!entry) throw new Error("页面槽不存在：" + page.name);

    let definition = page.component ?? this.definitions.get(page);
    if (!definition && page.load) {
      definition = await page.load();
      this.definitions.set(page, definition);
    }
    if (!definition) throw new Error("页面没有 component：" + page.name);

    // 同一页面、参数没变就复用内容；参数变了才重建这一页的内容
    if (!entry.content || !sameParams(entry.params, params)) {
      if (entry.content) entry.content.remove();
      const factory = this.ui.defineComponent(definition);
      entry.content = factory(params);
      entry.slot.add(entry.content);
      entry.params = { ...params };
    }

    this.ui.activate(entry.slot);
    this.outlet.activate(entry.slot);
    this.current = { page, params, handle: entry.content };
    for (const listener of this.listeners) listener(this.current);
    return entry.content;
  }

  /** 只按 path 模式找页面，不导航、不改 current；找不到返回 null。 */
  resolve(path: string): RouteMatch | null {
    for (const page of this.pages) {
      if (!page.path) continue;
      const params = matchPath(page.path, path);
      if (params) return { page, params };
    }
    return null;
  }

  async goPath(path: string): Promise<RouteResult> {
    const match = this.resolve(path);
    if (match) {
      const handle = await this.go(match.page.name, match.params);
      return { matched: true, usedFallback: false, state: this.current!, handle };
    }
    if (this.fallback) {
      const handle = await this.go(this.fallback.name, {});
      return { matched: false, usedFallback: true, state: this.current!, handle };
    }
    return { matched: false, usedFallback: false, state: null, handle: null };
  }

  /**
   * 启动导航：不传目标时去 routes 的第一页；字符串以 / 开头按 path，
   * 否则先按页面名找、找不到再按 path；也可以直接传 PageDefinition。
   */
  async start(target?: string | PageDefinition): Promise<RouteResult> {
    let page: PageDefinition | undefined;
    if (typeof target === "string") {
      if (!target.startsWith("/")) page = this.pages.find((item) => item.name === target);
      if (!page) return this.goPath(target);
    } else {
      page = target ?? this.pages[0];
    }
    if (!page) return { matched: false, usedFallback: false, state: null, handle: null };
    const handle = await this.go(page.name, {});
    return { matched: true, usedFallback: false, state: this.current!, handle };
  }
}

export interface AppOptions {
  sdk: Sdk;
  shell: ComponentDefinition<unknown, ShellHandle>;
  routes: readonly PageDefinition[];
  fallback?: PageDefinition;
  /**
   * 构造时自动开始的首屏路由：字符串以 `/` 开头按 path，否则先按页面名（找不到再按 path）；
   * 也可以直接传 PageDefinition。不传则保持“先空着，调用 go / goPath / start 才出内容”的行为。
   */
  initial?: string | PageDefinition;
}

export class App {
  readonly ui: Ui;
  readonly shell: ShellHandle;
  readonly router: Router;
  readonly initial: string | PageDefinition | undefined;
  /** 构造时按 initial 启动的 Promise；没传 initial 时为 null。懒加载页面要等它。 */
  readonly ready: Promise<RouteResult> | null;

  constructor(opts: AppOptions) {
    this.ui = createUi(opts.sdk);
    const Shell = this.ui.defineComponent(opts.shell);
    const shell = Shell();
    const outlet = (shell as unknown as Record<string, unknown>).outlet;
    if (!(outlet instanceof Handle)) throw new Error("shell 必须返回 outlet 子句柄");
    this.shell = shell as ShellHandle;
    this.ui.root.add(shell);
    this.router = new Router(this.ui, new Outlet(outlet), opts.routes, opts.fallback);
    this.router.install();
    this.initial = opts.initial;
    this.ready = opts.initial === undefined ? null : this.router.start(opts.initial);
  }

  /** 没有 initial 时显式启动（默认去 routes 第一页），或换一个初始目标。 */
  start(initial?: string | PageDefinition): Promise<RouteResult> {
    return this.router.start(initial ?? this.initial);
  }

  go(name: string, params: Record<string, string> = {}): Promise<Handle> {
    return this.router.go(name, params);
  }

  goPath(path: string): Promise<RouteResult> {
    return this.router.goPath(path);
  }
}

export function createApp(opts: AppOptions): App {
  return new App(opts);
}
