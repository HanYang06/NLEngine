import type { SdkNode } from "./index.js";

/** 组件的代码身份：组件名和可比较的引用。 */
export interface ComponentIdentity {
  readonly name: string;
}

/** Handle 需要的宿主能力；Ui 实现它。离线时这些方法不会被调用。 */
export interface HandleHost {
  readonly mounted: boolean;
  /** 这个 handle 是否真的在已挂载的根下面（新组件的局部树在 add 前不算） */
  isAttached?(handle: Handle): boolean;
  newId(): string;
  insert?(parent: Handle, child: Handle, before?: Handle | null): void;
  remove?(parent: Handle, child: Handle): void;
  move?(child: Handle, parent: Handle, before?: Handle | null): void;
  patch?(handle: Handle, patch: Record<string, unknown>): void;
}

const OBJECT_FIELDS = ["settings", "bind", "on", "slot", "collection", "a11y"] as const;

/** 本地按路径写，和引擎 setPath 同一套语义 */
function setPathOn(target: Record<string, unknown>, segs: string[], value: unknown): void {
  let cur = target;
  for (let i = 0; i < segs.length - 1; i++) {
    const key = segs[i]!;
    const next = cur[key];
    if (next === null || typeof next !== "object" || Array.isArray(next)) cur[key] = {};
    cur = cur[key] as Record<string, unknown>;
  }
  cur[segs[segs.length - 1]!] = value;
}

function randomId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function cloneJson<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * 一棵可变的 UI 子树。
 * 组件定义是 class，Handle 是实例；parent / children / order 由 Handle 维护。
 * Phase 1 只支持离线构建：mount 之后再改结构会抛错，Phase 3 接上 insert。
 */
export class Handle {
  readonly node: SdkNode;
  parent: Handle | null = null;
  readonly children: Handle[] = [];
  component: ComponentIdentity | null = null;
  name: string | null = null;

  private readonly host: HandleHost | null;
  private _alive = true;

  constructor(node: SdkNode, host: HandleHost | null = null) {
    if (node.layout && node.layout.length > 0) {
      throw new Error("Handle 不接受 layout，请用 add() / insertBefore() 挂子节点");
    }
    this.node = { ...node };
    this.host = host;
  }

  get id(): string {
    return this.node.id;
  }

  get kind(): string {
    return this.node.kind;
  }

  get alive(): boolean {
    return this._alive;
  }

  get root(): Handle {
    return this.parent ? this.parent.root : this;
  }

  /** 只有真的接在已挂载的根上才发结构/属性消息；新组件的局部树在 add 前仍然离线。 */
  private get attached(): boolean {
    return this.host?.isAttached ? this.host.isAttached(this) : Boolean(this.host?.mounted);
  }

  /** 追加子节点；挂载后 Phase 1 不支持。 */
  add(...children: Handle[]): this {
    this.assertAlive();
    this.assertMutable("insert");
    const seen = new Set<Handle>();
    for (const child of children) {
      if (!(child instanceof Handle)) throw new Error("add 只接受 Handle");
      if (seen.has(child)) throw new Error("同一个子节点不能在一次 add 里重复出现");
      seen.add(child);
      if (child === this || child.contains(this)) throw new Error("不能把节点加到自己的子树里");
      if (!child.alive) throw new Error("不能添加已经删除的节点");
      if (child.parent) throw new Error("节点已经挂载：" + child.id + "；用 moveTo 移动或 clone 复制");
    }
    for (const child of children) {
      child.parent = this;
      this.children.push(child);
    }
    this.renumber();
    if (this.attached) {
      for (const child of children) this.host?.insert?.(this, child);
    }
    return this;
  }

  addTo(parent: Handle): this {
    parent.add(this);
    return this;
  }

  insertBefore(ref: Handle, child: Handle): this {
    this.assertAlive();
    this.assertMutable("insert");
    const index = this.children.indexOf(ref);
    if (index < 0) throw new Error("insertBefore 的参照节点不在这个父节点下");
    if (!(child instanceof Handle)) throw new Error("insertBefore 只接受 Handle");
    if (child === this || child.contains(this)) throw new Error("不能把节点加到自己的子树里");
    if (!child.alive) throw new Error("不能添加已经删除的节点");
    if (child.parent) throw new Error("节点已经挂载：" + child.id + "；用 moveTo 移动或 clone 复制");
    child.parent = this;
    this.children.splice(index, 0, child);
    this.renumber();
    if (this.attached) this.host?.insert?.(this, child, ref);
    return this;
  }

  /** 删子节点；不传参数时删自己。 */
  remove(child?: Handle): this {
    this.assertAlive();
    if (!child) {
      this.assertMutable("remove");
      if (this.parent) this.parent.remove(this);
      else this.markDead();
      return this;
    }
    this.assertMutable("remove");
    const index = this.children.indexOf(child);
    if (index < 0) return this;
    this.children.splice(index, 1);
    child.parent = null;
    this.renumber();
    if (this.attached) this.host?.remove?.(this, child);
    child.markDead();
    return this;
  }

  clear(): this {
    this.assertAlive();
    this.assertMutable("remove");
    for (const child of [...this.children]) this.remove(child);
    return this;
  }

  /** 移动自己到另一个父节点。 */
  moveTo(parent: Handle, before?: Handle): this {
    this.assertAlive();
    this.assertMutable("move");
    parent.assertAlive();
    parent.assertMutable("move");
    if (parent === this || this.contains(parent)) throw new Error("不能把节点移进自己的子树");
    if (before && before.parent !== parent) throw new Error("moveTo 的 before 不在目标父节点下");
    if (before === this) return this;
    this.detach();
    this.attachLocal(parent, before);
    if (this.attached) this.host?.move?.(this, parent, before);
    return this;
  }

  /**
   * 改节点字段。对象字段（settings / slot / a11y / on / bind …）**按子键**更新：
   * 本地合并，线上发点号路径（`settings.text`），和引擎「按路径替换」的语义一致——
   * 不然本地留着 variant、引擎整块换掉，resync 时会看到回跳。
   */
  set(patch: Record<string, unknown>): this {
    this.assertAlive();
    this.assertMutable("patch");
    const node = this.node as unknown as Record<string, unknown>;
    const wire: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(patch)) {
      if (key === "id" || key === "kind" || key === "layout" || key === "children") {
        throw new Error("set 不能修改 " + key);
      }
      const segs = key.split(".");
      if (segs.length > 1) {
        // 直接写点号路径时也只改那一层，不在本地留一个 "settings.text" 字面量键
        setPathOn(node, segs, value);
        wire[key] = value;
        continue;
      }
      if (!(OBJECT_FIELDS as readonly string[]).includes(key)) {
        node[key] = value;
        wire[key] = value;
        continue;
      }
      if (value === null || typeof value !== "object" || Array.isArray(value)) {
        node[key] = value;
        wire[key] = value;
        continue;
      }
      const current = node[key];
      if (current === null || typeof current !== "object" || Array.isArray(current)) {
        node[key] = {};
      }
      for (const [sub, subValue] of Object.entries(value as Record<string, unknown>)) {
        setPathOn(node, [key, sub], subValue);
        wire[key + "." + sub] = subValue;
      }
    }
    if (this.attached) this.host?.patch?.(this, wire);
    return this;
  }

  on(type: string, action: string): this {
    this.assertAlive();
    this.assertMutable("patch");
    this.node.on = { ...(this.node.on ?? {}), [type]: action };
    if (this.attached) this.host?.patch?.(this, { on: this.node.on });
    return this;
  }

  /** 绑定只能在创建期设置；挂载后需要重建。 */
  bind(field: string, path: string): this {
    this.assertAlive();
    this.assertNotMounted("bind");
    this.node.bind = { ...(this.node.bind ?? {}), [field]: path };
    return this;
  }

  find(predicate: (h: Handle) => boolean): Handle | null {
    if (predicate(this)) return this;
    for (const child of this.children) {
      const hit = child.find(predicate);
      if (hit) return hit;
    }
    return null;
  }

  findAll(predicate: (h: Handle) => boolean): Handle[] {
    const out: Handle[] = [];
    this.walk((h) => {
      if (predicate(h)) out.push(h);
    });
    return out;
  }

  findByName(name: string): Handle | null {
    return this.find((h) => h.name === name || h.node.title === name);
  }

  path(): string {
    const label = this.name ?? this.node.title ?? this.kind;
    return this.parent ? this.parent.path() + "/" + label : label;
  }

  contains(other: Handle): boolean {
    if (other === this) return true;
    return this.children.some((child) => child.contains(other));
  }

  /** 导出纯数据：去掉 parent / children / 方法，只保留 Node。 */
  toNode(): SdkNode {
    this.assertAlive();
    const out = { ...(this.node as unknown as Record<string, unknown>) };
    out.id = this.id;
    out.kind = this.kind;
    out.order = this.node.order;
    delete out.layout;
    for (const key of OBJECT_FIELDS) {
      if (out[key] !== undefined) out[key] = cloneJson(out[key]);
    }
    if (this.children.length > 0) out.layout = this.children.map((child) => child.toNode());
    return out as unknown as SdkNode;
  }

  /** 深拷贝整棵子树，包含组件名和 slot 句柄；新 id。 */
  clone(): this {
    this.assertAlive();
    const map = new Map<string, Handle>();
    const cloneRec = (source: Handle): Handle => {
      const raw = { ...(source.node as unknown as Record<string, unknown>) };
      raw.id = source.host ? source.host.newId() : randomId();
      raw.order = source.node.order;
      delete raw.layout;
      for (const key of OBJECT_FIELDS) {
        if (raw[key] !== undefined) raw[key] = cloneJson(raw[key]);
      }
      const copy = new Handle(raw as unknown as SdkNode, source.host);
      copy.component = source.component;
      copy.name = source.name;
      map.set(source.id, copy);
      for (const child of source.children) {
        const childCopy = cloneRec(child);
        childCopy.parent = copy;
        copy.children.push(childCopy);
      }
      copy.renumber();
      for (const [key, value] of Object.entries(source as unknown as Record<string, unknown>)) {
        if (key === "parent") continue;
        if (value instanceof Handle) {
          const mapped = map.get(value.id);
          if (mapped) (copy as unknown as Record<string, unknown>)[key] = mapped;
        }
      }
      return copy;
    };
    return cloneRec(this) as this;
  }

  is(def: ComponentIdentity): boolean {
    return this.component === def || this.name === def.name;
  }

  private walk(fn: (h: Handle) => void): void {
    fn(this);
    for (const child of this.children) child.walk(fn);
  }

  private attachLocal(parent: Handle, before?: Handle): void {
    if (before) {
      const index = parent.children.indexOf(before);
      if (index < 0) throw new Error("attachLocal 的 before 不在父节点下");
      parent.children.splice(index, 0, this);
    } else {
      parent.children.push(this);
    }
    this.parent = parent;
    parent.renumber();
  }

  private detach(): void {
    if (!this.parent) return;
    const index = this.parent.children.indexOf(this);
    if (index >= 0) this.parent.children.splice(index, 1);
    this.parent.renumber();
    this.parent = null;
  }

  private renumber(): void {
    this.children.forEach((child, index) => {
      child.node.order = (index + 1) * 10;
    });
  }

  private assertAlive(): void {
    if (!this._alive) throw new Error("Handle 已失效：" + this.id);
  }

  private assertMutable(op: "insert" | "remove" | "move" | "patch"): void {
    if (!this.attached) return;
    if (!this.host?.[op]) throw new Error(op + " 在挂载后暂不支持");
  }

  private assertNotMounted(op: string): void {
    if (this.host?.mounted) throw new Error(op + " 在挂载后暂不支持");
  }

  private markDead(): void {
    this._alive = false;
    this.parent = null;
    for (const child of this.children) child.markDead();
  }
}
