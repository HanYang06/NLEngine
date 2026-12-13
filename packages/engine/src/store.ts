import type { Handle } from "./kinds.js";
import type { Id, Node } from "./types.js";

/** 平表里的一条：节点本身 + 它在树里的位置 + 它的 DOM 句柄。 */
export interface Rec {
  node: Node;
  parent: Id | null;
  children: Id[];
  handle: Handle | null;
  attached: boolean;
  /**
   * 在父亲 layout 里的位置。
   * order 相等（或都由 layout 推出来）时用它兜底，保证排序稳定、不随 id 抖。
   */
  layoutIndex: number;
}

/**
 * 树的内存形态：一张 id → 记录的表。
 * 嵌套只在传输时存在，进来就摊平；同一时刻只有这一份。
 */
export class Store {
  readonly nodes = new Map<Id, Rec>();

  clear(): void {
    this.nodes.clear();
  }

  get(id: Id): Rec | undefined {
    return this.nodes.get(id);
  }

  must(id: Id): Rec {
    const rec = this.nodes.get(id);
    if (!rec) throw new Error("node not found: " + id);
    return rec;
  }

  add(node: Node, parent: Id | null, layoutIndex = 0): Rec {
    const rec: Rec = { node, parent, children: [], handle: null, attached: false, layoutIndex };
    this.nodes.set(node.id, rec);
    if (parent !== null) this.insertOrdered(this.must(parent), node.id);
    return rec;
  }

  /**
   * 按 order 插到正确位置。
   * 不能"push 之后整个 sort"——那样每加一个孩子都要排一次，一万个孩子就是平方。
   * 顺序本来就是升序时这里是 O(1)。
   */
  private insertOrdered(parent: Rec, id: Id): void {
    const order = this.must(id).node.order ?? 0;
    const kids = parent.children;
    let i = kids.length;
    while (i > 0 && (this.must(kids[i - 1]!).node.order ?? 0) > order) i--;
    kids.splice(i, 0, id);
  }

  /**
   * 按 order 升序；order 相同（或没写）用 layout 位置兜底，最后才用 id。
   * 这样「没写 order 的树」在 replace / insert / move 之后不会突然按 id 重排。
   */
  sort(rec: Rec): void {
    rec.children.sort((a, b) => {
      const ra = this.must(a);
      const rb = this.must(b);
      const oa = ra.node.order;
      const ob = rb.node.order;
      if (oa === undefined || ob === undefined) {
        if (oa !== undefined) return -1;
        if (ob !== undefined) return 1;
      } else if (oa !== ob) {
        return oa - ob;
      }
      if (ra.layoutIndex !== rb.layoutIndex) return ra.layoutIndex - rb.layoutIndex;
      return a < b ? -1 : a > b ? 1 : 0;
    });
  }

  /** 批量删除：一次过，避免每删一个都扫一遍列表 */
  removeMany(ids: Id[]): Id[] {
    const out: Id[] = [];
    for (const id of ids) {
      const rec = this.nodes.get(id);
      if (!rec) continue;
      const stack: Id[] = [id];
      while (stack.length > 0) {
        const cur = stack.pop()!;
        const r = this.nodes.get(cur);
        if (!r) continue;
        stack.push(...r.children);
        this.nodes.delete(cur);
        out.push(cur);
      }
    }
    return out;
  }

  /** 连根拔掉，返回删掉的所有 id */
  removeSubtree(id: Id): Id[] {
    const rec = this.nodes.get(id);
    if (!rec) return [];
    const out: Id[] = [];
    const stack: Id[] = [id];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      const r = this.nodes.get(cur);
      if (!r) continue;
      stack.push(...r.children);
      this.nodes.delete(cur);
      out.push(cur);
    }
    if (rec.parent !== null) {
      const p = this.nodes.get(rec.parent);
      if (p) p.children = p.children.filter((c) => c !== id);
    }
    return out;
  }

  /** 深度优先走一遍（父在子前） */
  walk(id: Id, fn: (rec: Rec, depth: number) => void, depth = 0): void {
    const stack: Array<{ id: Id; depth: number }> = [{ id, depth }];
    while (stack.length > 0) {
      const frame = stack.pop()!;
      const rec = this.nodes.get(frame.id);
      if (!rec) continue;
      fn(rec, frame.depth);
      for (let i = rec.children.length - 1; i >= 0; i--) {
        stack.push({ id: rec.children[i]!, depth: frame.depth + 1 });
      }
    }
  }
}

/** 读 "a.b.c" 这种路径 */
export function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const seg of path.split(".")) {
    if (cur === null || cur === undefined) return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }
  return cur;
}

/** 路径切好一次，反复用（热路径上别每项都 split） */
export function segsOf(path: string): string[] {
  return path.split(".");
}

export function getSegs(obj: unknown, segs: string[]): unknown {
  let cur: unknown = obj;
  for (const seg of segs) {
    if (cur === null || cur === undefined) return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }
  return cur;
}

export function setSegs(obj: Record<string, unknown>, segs: string[], value: unknown): void {
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < segs.length - 1; i++) {
    const k = segs[i]!;
    const next = cur[k];
    if (next === null || typeof next !== "object") cur[k] = {};
    cur = cur[k] as Record<string, unknown>;
  }
  cur[segs[segs.length - 1]!] = value;
}

/** 写 "a.b.c"，中间缺的层自动补成对象 */
export function setPath(obj: Record<string, unknown>, path: string, value: unknown): void {
  const segs = path.split(".");
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < segs.length - 1; i++) {
    const k = segs[i]!;
    const next = cur[k];
    if (next === null || typeof next !== "object") cur[k] = {};
    cur = cur[k] as Record<string, unknown>;
  }
  cur[segs[segs.length - 1]!] = value;
}

/** RFC 7386 merge patch：null 表示删除 */
export function mergePatch(target: unknown, patch: unknown): unknown {
  if (patch === null || patch === undefined) return patch;
  if (typeof patch !== "object" || Array.isArray(patch)) return patch;
  const out: Record<string, unknown> =
    target && typeof target === "object" && !Array.isArray(target)
      ? { ...(target as Record<string, unknown>) }
      : {};
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (v === null) delete out[k];
    else out[k] = mergePatch(out[k], v);
  }
  return out;
}

/**
 * 原地 merge（RFC 7386 语义）。
 * 之前每次都 `{ ...target }`，五万条的 map 光复制就要 40ms——
 * 引擎自己持有这份数据，改一份就够了，没必要每轮都重建。
 */
export function mergePatchInPlace(target: Record<string, unknown>, patch: unknown): Record<string, unknown> {
  if (patch === null || patch === undefined) return target;
  if (typeof patch !== "object" || Array.isArray(patch)) return target;
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    if (v === null) {
      delete target[k];
      continue;
    }
    if (typeof v === "object" && !Array.isArray(v)) {
      const cur = target[k];
      if (cur !== null && typeof cur === "object" && !Array.isArray(cur)) {
        mergePatchInPlace(cur as Record<string, unknown>, v);
      } else {
        // 新分支：拷一份进来，别和调用方的对象共用
        target[k] = JSON.parse(JSON.stringify(v));
      }
      continue;
    }
    target[k] = v;
  }
  return target;
}

/** 收集 patch 里所有叶子路径（数组下标也展开成点号） */
export function collectPaths(patch: unknown, prefix = "", out: string[] = []): string[] {
  if (patch === null || typeof patch !== "object") {
    if (prefix) out.push(prefix);
    return out;
  }
  if (Array.isArray(patch)) {
    if (prefix) out.push(prefix);
    return out;
  }
  for (const [k, v] of Object.entries(patch as Record<string, unknown>)) {
    collectPaths(v, prefix ? prefix + "." + k : k, out);
  }
  return out;
}
