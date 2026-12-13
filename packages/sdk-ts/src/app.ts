import type { ComponentDefinition } from "./component.js";
import { Handle } from "./handle.js";
import type { Sdk } from "./index.js";
import { Ui, createUi } from "./ui.js";

export interface ShellHandle extends Handle {
  outlet: Handle;
}

export interface PageDefinition {
  readonly name: string;
  /** 可选的 URL 模式，例如 /users/:id；没有 path 的页面只能按 name 导航。 */
  readonly path?: string;
  readonly component?: ComponentDefinition;
  readonly load?: () => Promise<ComponentDefinition>;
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

  /** 建页面槽、挂到位置，然后一次性 mount。由 App 在构造时调用。 */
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

  onChange(cb: (state: RouteState | null) => void): void {
    this.listeners.push(cb);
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

  async goPath(path: string): Promise<Handle> {
    for (const page of this.pages) {
      if (!page.path) continue;
      const params = matchPath(page.path, path);
      if (params) return this.go(page.name, params);
    }
    if (this.fallback) return this.go(this.fallback.name, {});
    throw new Error("没有匹配的页面：" + path);
  }
}

export interface AppOptions {
  sdk: Sdk;
  shell: ComponentDefinition<unknown, ShellHandle>;
  routes: readonly PageDefinition[];
  fallback?: PageDefinition;
}

export class App {
  readonly ui: Ui;
  readonly shell: ShellHandle;
  readonly router: Router;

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
  }

  go(name: string, params: Record<string, string> = {}): Promise<Handle> {
    return this.router.go(name, params);
  }

  goPath(path: string): Promise<Handle> {
    return this.router.goPath(path);
  }
}

export function createApp(opts: AppOptions): App {
  return new App(opts);
}
