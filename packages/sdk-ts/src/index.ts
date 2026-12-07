import type { KindName } from "./generated/kinds.js";

/**
 * SDK 的最小骨架：只做三件事——
 * 造节点（id 出生时发）、声明绑定、把树组装成可以发出去的样子。
 *
 * 它不求值：数据怎么变成节点，是引擎的事。
 */

export interface SdkNode {
  id: string;
  kind: KindName;
  order: number;
  layout?: SdkNode[];
  settings?: Record<string, unknown>;
  bind?: Record<string, string>;
  on?: Record<string, string>;
  class?: string;
  title?: string;
  slot?: Record<string, unknown>;
  collection?: Record<string, unknown>;
  a11y?: Record<string, unknown>;
}

export interface SdkOptions {
  /** id 出生器；默认 16 位十六进制随机。同一个节点作废之前只发一次。 */
  newId?: () => string;
}

function randomId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export class Sdk {
  private newId: () => string;
  constructor(opts: SdkOptions = {}) {
    this.newId = opts.newId ?? randomId;
  }

  /** 造一个节点。id 在这一刻出生，之后不再变。 */
  node(kind: KindName, init: Omit<Partial<SdkNode>, "id" | "kind"> = {}): SdkNode {
    return { id: this.newId(), kind, order: 0, ...init };
  }

  /** 顺手排一下 order（10、20、30……），让插入有空间 */
  stack(children: SdkNode[]): SdkNode[] {
    return children.map((c, i) => ({ ...c, order: (i + 1) * 10 }));
  }

  /** 组装成文档 */
  document(root: SdkNode, init: { pages?: unknown[]; active?: string; data?: Record<string, unknown> } = {}) {
    return {
      schema: "dendro.tree/1",
      version: 1,
      root,
      pages: init.pages ?? [],
      active: init.active ?? "",
      data: init.data ?? {},
    };
  }
}
