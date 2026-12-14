import { Handle, type HandleHost } from "./handle.js";
import type { ComponentDefinition, ComponentFactory } from "./component.js";
import type { ComponentPackage } from "./package.js";
import { ComponentRegistry } from "./registry.js";
import type { Sdk, SdkNode, NodeInit } from "./index.js";
import type { KindName } from "./generated/kinds.js";

export interface PageEntry {
  readonly handle: Handle;
  readonly title: string;
  readonly route: string;
}

export interface UiOptions {
  data?: Record<string, unknown>;
}

export interface MountOptions {
  active?: Handle;
  data?: Record<string, unknown>;
}

function mergeData(target: Record<string, unknown>, patch: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(patch)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    if (value === null) {
      delete target[key];
      continue;
    }
    const current = target[key];
    if (
      value !== undefined &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      current !== null &&
      typeof current === "object" &&
      !Array.isArray(current)
    ) {
      mergeData(current as Record<string, unknown>, value as Record<string, unknown>);
    } else {
      target[key] = value;
    }
  }
}

/**
 * 高层 UI：Handle 场景图 + 组件工厂 + 挂载。
 * 只负责结构；数据、动作、事件仍然走 Sdk。
 */
export class Ui implements HandleHost {
  readonly sdk: Sdk;
  readonly root: Handle;
  readonly pages: PageEntry[] = [];
  readonly registry = new ComponentRegistry();

  private _mounted = false;
  private _disposed = false;
  private initialData: Record<string, unknown>;
  private activePage: Handle | null = null;
  private readonly factories = new Map<ComponentDefinition, ComponentFactory<never, Handle>>();
  private readonly unsubscribeResync: () => void;

  constructor(sdk: Sdk, opts: UiOptions = {}) {
    this.sdk = sdk;
    this.initialData = opts.data ?? {};
    this.root = this.make("app", { order: 0 });
    this.unsubscribeResync = this.sdk.onResync((expect) => {
      if (!this._mounted) return;
      this.sdk.version = expect;
      this._mounted = false;
      this.mount(this.activePage ? { active: this.activePage } : {});
    });
  }

  get mounted(): boolean {
    return this._mounted;
  }

  isAttached(handle: Handle): boolean {
    return this._mounted && handle.root === this.root;
  }

  get disposed(): boolean {
    return this._disposed;
  }

  /** 解绑 resync 回调并停用：同一个 Sdk 上换一个新 Ui 之前先调它 */
  dispose(): void {
    if (this._disposed) return;
    this._disposed = true;
    this._mounted = false;
    this.unsubscribeResync();
  }

  newId(): string {
    return this.sdk.createId();
  }

  insert(parent: Handle, child: Handle, before?: Handle | null): void {
    this.sdk.insert(parent.id, child.toNode(), before?.id);
  }

  remove(_parent: Handle, child: Handle): void {
    this.sdk.remove(child.id);
  }

  move(child: Handle, parent: Handle, before?: Handle | null): void {
    this.sdk.move(child.id, parent.id, undefined, before?.id);
  }

  patch(handle: Handle, patch: Record<string, unknown>): void {
    this.sdk.patch(handle.id, patch);
  }

  app(init?: NodeInit<"app">): Handle {
    return this.make("app", init);
  }

  column(init?: NodeInit<"column">): Handle {
    return this.make("column", init);
  }

  row(init?: NodeInit<"row">): Handle {
    return this.make("row", init);
  }

  list(init?: NodeInit<"list">): Handle {
    return this.make("list", init);
  }

  grid(init?: NodeInit<"grid">): Handle {
    return this.make("grid", init);
  }

  text(init?: NodeInit<"text">): Handle {
    return this.make("text", init);
  }

  button(init?: NodeInit<"button">): Handle {
    return this.make("button", init);
  }

  input(init?: NodeInit<"input">): Handle {
    return this.make("input", init);
  }

  /** 页面是一个 column，同时登记到 ui.pages，mount 时写入 document.pages。 */
  page(init: { title: string; route: string } & NodeInit<"column">): Handle {
    const { title, route, ...rest } = init;
    const handle = this.column({ ...rest, title });
    this.pages.push({ handle, title, route });
    return handle;
  }

  /** 离线构建完成后一次性 install。 */
  mount(opts: MountOptions = {}): void {
    this.assertAlive();
    if (this._mounted) throw new Error("已经 mount；resync 会自动重装");
    for (const page of this.pages) {
      if (!this.root.contains(page.handle)) throw new Error("页面没有挂到 root：" + page.title);
    }
    const pages = this.pages.map((page) => ({
      id: page.handle.id,
      title: page.title,
      route: page.route,
    }));
    if (opts.data) this.initialData = opts.data;
    const active = opts.active ?? this.activePage ?? this.pages[0]?.handle ?? null;
    this.activePage = active;
    this.sdk.install(
      this.sdk.document(this.root.toNode(), { pages, active: active?.id ?? "", data: this.initialData }),
    );
    this._mounted = true;
  }

  data(patch: Record<string, unknown>): void {
    this.assertAlive();
    mergeData(this.initialData, patch);
    if (this._mounted) this.sdk.data(patch);
  }

  activate(page: Handle): void {
    this.assertAlive();
    this.activePage = page;
    this.sdk.activate(page.id);
  }

  /** 把 UI 无关的组件定义绑定到当前 Ui，返回可直接调用的工厂。 */
  defineComponent<P, H extends Handle>(def: ComponentDefinition<P, H>): ComponentFactory<P, H> {
    const cached = this.factories.get(def as ComponentDefinition);
    if (cached) return cached as unknown as ComponentFactory<P, H>;
    this.registry.add(def);
    const factory = ((props?: P) => {
      const handle = def.create(this, props as P);
      handle.component = def;
      handle.name = def.name;
      if (!handle.node.title) handle.node.title = def.name;
      for (const [key, value] of Object.entries(handle as unknown as Record<string, unknown>)) {
        if (key === "parent") continue;
        if (value instanceof Handle && !value.node.title) {
          value.node.title = def.name + "." + key;
        }
      }
      for (const slot of def.slots ?? []) {
        const value = (handle as unknown as Record<string, unknown>)[slot];
        if (!(value instanceof Handle)) throw new Error("组件 " + def.name + " 缺少 slot：" + slot);
      }
      return handle;
    }) as ComponentFactory<P, H>;
    Object.defineProperty(factory, "definition", { value: def });
    Object.defineProperty(factory, "name", { value: def.name });
    this.factories.set(def as ComponentDefinition, factory as unknown as ComponentFactory<never, Handle>);
    return factory;
  }

  /** 把 npm 包里的组件定义批量绑定到当前 Ui，并登记 registry；返回 name -> 工厂。 */
  installPackage(pkg: ComponentPackage): Record<string, ComponentFactory> {
    const out: Record<string, ComponentFactory> = {};
    for (const def of pkg.components) out[def.name] = this.defineComponent(def);
    return out;
  }

  use<P, H extends Handle>(def: ComponentDefinition<P, H>, props?: P): H {
    return this.defineComponent(def)(props);
  }

  onEvent(cb: Parameters<Sdk["onEvent"]>[0]): void {
    this.sdk.onEvent(cb);
  }

  onFault(cb: Parameters<Sdk["onFault"]>[0]): void {
    this.sdk.onFault(cb);
  }

  onResync(cb: Parameters<Sdk["onResync"]>[0]): void {
    this.sdk.onResync(cb);
  }

  onGeometry(cb: Parameters<Sdk["onGeometry"]>[0]): void {
    this.sdk.onGeometry(cb);
  }

  /** 通用 kind 工厂：与 `sdk.node(kind, init)` 同一份字段契约，返回可直接挂到树的 Handle。 */
  make<K extends KindName>(kind: K, init?: NodeInit<K>): Handle {
    this.assertAlive();
    const node: SdkNode = this.sdk.node(kind, init ?? ({} as NodeInit<K>));
    return new Handle(node, this);
  }

  private assertAlive(): void {
    if (this._disposed) throw new Error("Ui 已 dispose，不能再创建或操作句柄");
  }
}

export function createUi(sdk: Sdk, opts: UiOptions = {}): Ui {
  return new Ui(sdk, opts);
}
