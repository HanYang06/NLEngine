import type { Host, El } from "./host.js";
import type { Handle, Kind } from "./kinds.js";
import { fallbackKind } from "./kinds.js";
import type { Rec, Store } from "./store.js";

/** 树 → DOM 的那一层。唯一知道「元素怎么挂」的地方。 */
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
  ) {}

  private kindOf(rec: Rec): Kind {
    return this.kinds[rec.node.kind] ?? fallbackKind;
  }

  /** 建句柄（含整棵子树），不碰父容器。skip 命中时整棵子树都不建。 */
  ensureTree(rec: Rec, skip?: (rec: Rec) => boolean): void {
    if (skip?.(rec)) return;
    if (!rec.handle) {
      const kind = this.kindOf(rec);
      const h: Handle = kind.create({ host: this.host, node: rec.node });
      kind.update({ host: this.host, node: rec.node }, h);
      rec.handle = h;
      this.counts.created++;
    }
    for (const cid of rec.children) this.ensureTree(this.store.must(cid), skip);
  }

  /** 只更新自己这一层（属性、文字） */
  patchNode(rec: Rec): void {
    if (!rec.handle) return;
    this.kindOf(rec).update({ host: this.host, node: rec.node }, rec.handle);
    this.counts.patched++;
  }

  /** 子节点按 rec.children 的顺序重新落位（只挪该挪的） */
  reconcile(rec: Rec): void {
    const h = rec.handle;
    if (!h) return;
    let ref: El | null = null;
    for (let i = rec.children.length - 1; i >= 0; i--) {
      const child = this.store.must(rec.children[i]!);
      if (!this.visible(child)) continue;
      const ch = child.handle;
      if (!ch) continue;
      if (!child.attached) {
        this.host.insert(h.container, ch.el, ref);
        child.attached = true;
      } else if (this.host.next(ch.el) !== ref) {
        this.host.insert(h.container, ch.el, ref);
      }
      ref = ch.el;
    }
  }

  /** 从页面上摘下来，但元素留着（换页用） */
  detach(rec: Rec): void {
    if (!rec.handle || !rec.attached) return;
    const p = rec.parent === null ? null : this.store.get(rec.parent);
    if (p?.handle) this.host.remove(p.handle.container, rec.handle.el);
    rec.attached = false;
  }

  /** 真销毁：元素和子节点一起扔 */
  unmount(rec: Rec): void {
    const el = rec.handle?.el;
    if (el && rec.attached) {
      const p = rec.parent === null ? null : this.store.get(rec.parent);
      if (p?.handle) this.host.remove(p.handle.container, el);
    }
    for (const cid of rec.children) {
      const c = this.store.get(cid);
      if (c) this.unmount(c);
    }
    if (el) this.host.destroy(el);
    this.counts.removed++;
    rec.handle = null;
    rec.attached = false;
  }
}
