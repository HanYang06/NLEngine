import type { Host, El } from "./host.js";
import type { Handle, Kind } from "./kinds.js";
import { fallbackKind } from "./kinds.js";
import type { Rec, Store } from "./store.js";

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** 最长递增子序列：返回该留下的那些下标（其余的要搬） */
function longestIncreasing(values: number[]): Set<number> {
  const tails: number[] = [];
  const prev: number[] = new Array(values.length).fill(-1);
  const pos: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid]! < v) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = v;
    prev[i] = lo > 0 ? pos[lo - 1]! : -1;
    pos[lo] = i;
  }
  const out = new Set<number>();
  let cur = tails.length > 0 ? pos[tails.length - 1]! : -1;
  while (cur >= 0) {
    out.add(values[cur]!);
    cur = prev[cur]!;
  }
  return out;
}

export class Renderer {
  /** 本次更新实际动了多少个节点（决策文档里要盯的那个数） */
  readonly counts = { created: 0, patched: 0, removed: 0 };

  resetCounts(): void {
    this.counts.created = 0;
    this.counts.patched = 0;
    this.counts.removed = 0;
  }

  constructor(
    private store: Store,
    private host: Host,
    private kinds: Record<string, Kind>,
    /** 此刻该不该显示：换页时收起来的子树不该被 reconcile 又塞回去 */
    private visible: (rec: Rec) => boolean = () => true,
    /** 组件或宿主抛错：交回引擎记 fault，不中断其余节点 */
    private onError: (message: string) => void = () => {},
  ) {}

  private kindOf(rec: Rec): Kind {
    return this.kinds[rec.node.kind] ?? fallbackKind;
  }

  /** 只建这一个节点的句柄，不碰孩子（分块装载用） */
  ensureNode(rec: Rec): void {
    if (rec.handle) return;
    const kind = this.kindOf(rec);
    let h: Handle;
    let created = false;
    try {
      h = kind.create({ host: this.host, node: rec.node });
      created = true;
    } catch (error) {
      this.onError("组件创建失败：" + rec.node.kind + "（节点 " + rec.node.id + "）：" + errorText(error));
      h = this.fallbackHandle(rec);
    }
    if (created) {
      try {
        kind.update({ host: this.host, node: rec.node }, h);
      } catch (error) {
        this.onError("组件更新失败：" + rec.node.kind + "（节点 " + rec.node.id + "）：" + errorText(error));
      }
    }
    rec.handle = h;
    this.counts.created++;
  }

  /** 创建失败时的兜底：照样占一个位置，一眼能看出是坏的 */
  private fallbackHandle(rec: Rec): Handle {
    const h = fallbackKind.create({ host: this.host, node: rec.node });
    try {
      fallbackKind.update({ host: this.host, node: rec.node }, h);
    } catch {
      /* 兜底都失败就只能留个空元素 */
    }
    return h;
  }

  /** 建句柄（含整棵子树），不碰父容器。skip 命中时整棵子树都不建。 */
  ensureTree(rec: Rec, skip?: (rec: Rec) => boolean): void {
    const stack: Rec[] = [rec];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (skip?.(cur)) continue;
      this.ensureNode(cur);
      for (let i = cur.children.length - 1; i >= 0; i--) {
        stack.push(this.store.must(cur.children[i]!));
      }
    }
  }

  /** 只更新自己这一层（属性、文字） */
  patchNode(rec: Rec): void {
    if (!rec.handle) return;
    try {
      this.kindOf(rec).update({ host: this.host, node: rec.node }, rec.handle);
    } catch (error) {
      this.onError("组件更新失败：" + rec.node.kind + "（节点 " + rec.node.id + "）：" + errorText(error));
    }
    this.counts.patched++;
  }

  /** 节点已挂到 DOM 后调用组件的 mounted 钩子；钩子自己必须是幂等的。 */
  mounted(rec: Rec): void {
    if (!rec.handle) return;
    try {
      this.kindOf(rec).mounted?.({ host: this.host, node: rec.node }, rec.handle);
    } catch (error) {
      this.onError(
        "组件挂载钩子失败：" + rec.node.kind + "（节点 " + rec.node.id + "）：" + errorText(error),
      );
    }
  }

  /**
   * 子节点按 rec.children 的顺序落位。
   * 用最长递增子序列找出「本来就在正确相对顺序里」的那些，只搬剩下的。
   */
  reconcile(rec: Rec): void {
    const h = rec.handle;
    if (!h) return;
    const container = h.container;

    const desired = rec.children.map((id) => this.store.must(id)).filter((c) => this.visible(c) && c.handle);
    if (desired.length === 0) return;

    const indexByEl = new Map<El, number>();
    desired.forEach((c, i) => indexByEl.set(c.handle!.el, i));

    const current: number[] = [];
    for (let el = this.host.first(container); el; el = this.host.next(el)) {
      const i = indexByEl.get(el);
      if (i !== undefined) current.push(i);
    }

    const keep = longestIncreasing(current);

    let ref: El | null = null;
    for (let i = desired.length - 1; i >= 0; i--) {
      const child = desired[i]!;
      const el = child.handle!.el;
      if (!child.attached || !keep.has(i)) {
        this.host.insert(container, el, ref);
        child.attached = true;
      }
      ref = el;
    }
  }

  /** 从页面上摘下来，但元素留着（换页用） */
  detach(rec: Rec): void {
    if (!rec.handle || !rec.attached) return;
    const p = rec.parent === null ? null : this.store.get(rec.parent);
    if (p?.handle) this.host.remove(p.handle.container, rec.handle.el);
    rec.attached = false;
  }

  /** 真销毁：元素和子节点一起扔（显式栈，先卸后毁） */
  unmount(rec: Rec): void {
    type Frame = { rec: Rec; phase: 0 | 1 };
    const stack: Frame[] = [{ rec, phase: 0 }];
    while (stack.length > 0) {
      const frame = stack.pop()!;
      const cur = frame.rec;
      if (frame.phase === 0) {
        if (cur.handle) {
          try {
            this.kindOf(cur).destroy?.({ host: this.host, node: cur.node }, cur.handle);
          } catch (error) {
            this.onError(
              "组件卸载失败：" + cur.node.kind + "（节点 " + cur.node.id + "）：" + errorText(error),
            );
          }
        }
        const el = cur.handle?.el;
        if (el && cur.attached) {
          const p = cur.parent === null ? null : this.store.get(cur.parent);
          if (p?.handle) this.host.remove(p.handle.container, el);
        }
        stack.push({ rec: cur, phase: 1 });
        for (let i = cur.children.length - 1; i >= 0; i--) {
          const child = this.store.get(cur.children[i]!);
          if (child) stack.push({ rec: child, phase: 0 });
        }
        continue;
      }
      if (cur.handle?.el) this.host.destroy(cur.handle.el);
      this.counts.removed++;
      cur.handle = null;
      cur.attached = false;
    }
  }
}
