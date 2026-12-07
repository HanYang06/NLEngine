/** 节点的身份：16 位小写十六进制。出生即定，永不重算。 */
export type Id = string;

export interface A11y {
  role?: string;
  label?: string;
  description?: string;
}

/** 一格怎么摆。尺寸/对齐是"我在父容器里占哪格"，flow/gap/justify/items 是"我的孩子怎么排"。 */
export interface Slot {
  size?: { width?: string | number; height?: string | number };
  align?: "start" | "center" | "stretch";
  span?: number;
  flow?: "row" | "column" | "row-wrap" | "column-wrap";
  gap?: string | number;
  justify?: "start" | "center" | "end" | "between" | "around";
  items?: "start" | "center" | "end" | "stretch" | "baseline";
  scroll?: "x" | "y" | "both";
}

/** 数据驱动的子节点：树里声明模板，数据按 key 填充。 */
export interface Collection {
  source: string;
  key: string;
  select?: string;
  templates: Record<string, Node>;
  /** 窗口化：只实例化看得见的那一段；source 解析成 { total, offset, items } */
  window?: { itemHeight: number };
}

export interface Node {
  id: Id;
  kind: string;
  order: number;
  layout?: Node[];
  settings?: Record<string, unknown>;
  bind?: Record<string, string>;
  on?: Record<string, string>;
  emit?: Record<string, unknown>;
  slot?: Slot;
  collection?: Collection;
  a11y?: A11y;
  class?: string;
  title?: string;
}

export interface Page {
  id: Id;
  title: string;
  route: string;
}

export interface TreeDocument {
  schema: string;
  version: number;
  root: Node;
  pages?: Page[];
  active?: string;
  data?: Record<string, unknown>;
  ledger?: Record<string, unknown>;
}

/** 引擎发出去的事件。树里没有函数，所以只有「哪个节点 + 哪个动作」。 */
export interface EventMessage {
  nodeId: Id;
  type: string;
  action: string;
  value?: string;
  payload?: unknown;
}
