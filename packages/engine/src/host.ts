/**
 * 输出端口：引擎只认这几个动作，不认识 DOM。
 * 这样核心可以用假宿主测，浏览器适配器只是其中一种实现。
 */
export type El = unknown;

export interface Host {
  create(tag: string): El;
  setText(el: El, text: string): void;
  setAttr(el: El, name: string, value: string | null): void;
  setClass(el: El, value: string | null): void;
  /** CSS 自定义属性；value 为 null 表示移除 */
  setVar(el: El, name: string, value: string | null): void;
  insert(parent: El, child: El, before: El | null): void;
  remove(parent: El, child: El): void;
  /** 下一个兄弟元素（没有就 null） */
  next(el: El): El | null;
  clear(el: El): void;
  destroy(el: El): void;
  /** 读当前值（输入框用）；可选，假宿主可以不实现 */
  readValue?(el: El): string | null;
}
