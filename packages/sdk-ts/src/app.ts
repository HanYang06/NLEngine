import type { ComponentDefinition, ComponentFactory } from "./component.js";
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
  readonly handle: Handle;
}

export class Outlet {
  private page: Handle | null = null;

  constructor(readonly handle: Handle) {}

  get current(): Handle | null {
    return this.page;
  }

  mount(page: Handle): void {
    if (this.page) this.handle.clear();
    this.handle.add(page);
    this.page = page;
  }

  unmount(): void {
    if (!this.page) return;
    this.handle.clear();
    this.page = null;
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

export class Router {
  current: RouteState | null = null;
  private readonly factories = new Map<PageDefinition, ComponentFactory>();
  private readonly definitions = new Map<PageDefinition, ComponentDefinition>();
  private readonly listeners: Array<(state: RouteState | null) => void> = [];

  constructor(
    private readonly ui: Ui,
    private readonly outlet: Outlet,
    private readonly pages: readonly PageDefinition[],
    private readonly fallback?: PageDefinition,
  ) {}

  onChange(cb: (state: RouteState | null) => void): void {
    this.listeners.push(cb);
  }

  async go(name: string, params: Record<string, string> = {}): Promise<Handle> {
    const page = this.pages.find((item) => item.name === name) ?? this.fallback;
    if (!page) throw new Error("没有这个页面：" + name);
    let definition = page.component ?? this.definitions.get(page);
    if (!definition && page.load) {
      definition = await page.load();
      this.definitions.set(page, definition);
    }
    if (!definition) throw new Error("页面没有 component：" + page.name);
    let factory = this.factories.get(page);
    if (!factory) {
      factory = this.ui.defineComponent(definition);
      this.factories.set(page, factory);
    }
    const handle = factory(params);
    this.outlet.mount(handle);
    this.current = { page, params, handle };
    for (const listener of this.listeners) listener(this.current);
    return handle;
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
    this.ui.mount();
    this.router = new Router(this.ui, new Outlet(outlet), opts.routes, opts.fallback);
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
