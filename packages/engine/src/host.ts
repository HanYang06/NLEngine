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
  /** 写实际 CSS 属性（长写，kebab-case）；value 为 null 表示移除。slot 覆盖组件默认值靠它。 */
  setStyle?(el: El, name: string, value: string | null): void;
  insert(parent: El, child: El, before: El | null): void;
  remove(parent: El, child: El): void;
  /** 第一个子元素 */
  first(el: El): El | null;
  /** 下一个兄弟元素 */
  next(el: El): El | null;
  clear(el: El): void;
  destroy(el: El): void;
  /** 读当前值（输入框用） */
  readValue?(el: El): string | null;
  /** 仅 hydration 认领既有 DOM 时读取：按 data-nl-id 在 root 下找回元素 */
  claim?(root: El, id: string): El | null;
  /** 仅 hydration 结构校验/part 认领时读 attribute */
  getAttr?(el: El, name: string): string | null;
  /** 仅 hydration 认领 kind 内部 part；选择器限 tag / .class / tag.class */
  query?(root: El, selector: string): El | null;
  /**
   * 写「活属性」：value / checked 这类必须走 property。
   * 写成 attribute 只会改默认值，用户输入之后就不生效了。
   */
  setProp?(el: El, name: string, value: string | boolean | null): void;
  /** 元素是否已经挂在这个宿主里（模态初始打开等挂载时机用） */
  isConnected?(el: El): boolean;
  /** root 是否包含 target（含复合 kind 的内部 part） */
  contains?(root: El, target: El): boolean;
  /** 当前焦点元素（换页时存/还焦点用） */
  activeElement?(): El | null;
  focus?(el: El): void;
  /** 这个元素是不是正在输入法合成（拼音打一半） */
  isComposing?(el: El): boolean;
  /**
   * 打开 / 关闭模态：宿主负责焦点陷阱（Tab 在框内循环）、初始聚焦与关闭后归还焦点。
   * 引擎只负责在 open 从 false 变 true 时叫它，不碰具体 DOM。
   */
  enterModal?(el: El): void;
  exitModal?(el: El): void;
  /** 元素尺寸（只在滚动/尺寸变化时问，平时不读，省得强制布局） */
  size?(el: El): { width: number; height: number };
  /** 读滚动位置（只对声明了 slot.scroll 的节点问） */
  scrollOf?(el: El): { x: number; y: number };
  setScroll?(el: El, x: number, y: number): void;
}
