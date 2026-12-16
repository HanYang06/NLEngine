/** 树格式与消息协议的唯一定义来源。引擎和 SDK 都从这里取类型。 */

export type Id = string;

export interface A11y {
  role?: string;
  /** 对应 tabindex：0 让滚动区进入键盘顺序，-1 用于程序化聚焦。 */
  tabIndex?: number;
  label?: string;
  description?: string;
  /** 对应 aria-labelledby：填另一个节点的 id */
  labelledBy?: string;
  /** 对应 aria-describedby：填另一个节点的 id */
  describedBy?: string;
  /** 对应 aria-live：polite / assertive / off */
  live?: "polite" | "assertive" | "off";
  /** 对应 aria-level：标题层级，整数 1–6 */
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  /** 对应 aria-expanded：false 写 "false"，未写或移除则清除属性 */
  expanded?: boolean;
  /** 对应 aria-controls：被控制节点的 id，可用空格分隔多个 */
  controls?: string;
  /** 对应 aria-current */
  current?: "page" | "step" | "location" | "date" | "time" | "true" | "false";
  /** 对应 aria-haspopup */
  hasPopup?: "menu" | "listbox" | "tree" | "grid" | "dialog";
  /** 对应 aria-invalid：false 写 "false"，未写或移除则清除属性 */
  invalid?: boolean;
  /** 对应 aria-required：false 写 "false"，未写或移除则清除属性 */
  required?: boolean;
  /** 对应 aria-errormessage：错误信息节点的 id，可用空格分隔多个 */
  errormessage?: string;
}

export interface SlotSize {
  width?: string | number;
  height?: string | number;
}

/**
 * 节点级的盒子覆盖：数字按 px，字符串原样进 CSS（% / clamp() 都行）。
 * 颜色、圆角、阴影不在这里——那些归 kind 的 CSS；布局定位字段在这里。
 */
export interface Slot {
  size?: SlotSize;
  minSize?: SlotSize;
  maxSize?: SlotSize;
  padding?: string | number;
  margin?: string | number;
  aspectRatio?: string | number;
  overflow?: "visible" | "hidden" | "clip" | "auto";
  /** grid 子项放置；值写 CSS grid-area / grid-column / grid-row 的字符串 */
  gridArea?: string;
  gridColumn?: string;
  gridRow?: string;
  justifySelf?: "start" | "center" | "end" | "stretch";
  position?: "relative" | "absolute" | "fixed" | "sticky";
  top?: string | number;
  right?: string | number;
  bottom?: string | number;
  left?: string | number;
  zIndex?: number;
  align?: "start" | "center" | "stretch";
  flow?: "row" | "column" | "row-wrap" | "column-wrap";
  gap?: string | number;
  /** flex 子项：grow / shrink 无量纲，basis 数字按 px */
  grow?: number;
  shrink?: number;
  basis?: string | number;
  justify?: "start" | "center" | "end" | "between" | "around";
  items?: "start" | "center" | "end" | "stretch" | "baseline";
  scroll?: "x" | "y" | "both";
}

export interface Collection {
  source: string;
  key: string;
  select?: string;
  templates: Record<string, Node>;
  window?: { itemHeight: number };
}

export interface Node {
  id: Id;
  kind: string;
  /**
   * 兄弟排序号。缺省时按它在父亲 `layout` 里的位置算（10 / 20 / 30…）——
   * 由引擎在装载时归一化，SDK 的 `document()` 也会补上。
   */
  order?: number;
  layout?: Node[];
  settings?: Record<string, unknown>;
  bind?: Record<string, string>;
  on?: Partial<Record<EventType, NodeAction>>;
  slot?: Slot;
  collection?: Collection;
  a11y?: A11y;
  class?: string;
  title?: string;
  /** 不销毁的隐藏开关 */
  hidden?: boolean;
  /** 书写方向（HTML dir）；会继承到整棵子树。 */
  dir?: "ltr" | "rtl" | "auto";
}

/** 事件处理器：写 action 字符串，或写 `{ action, prevent }` 顺手阻止默认行为 */
export type NodeAction = string | { action: string; prevent?: boolean; stop?: boolean };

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
}

export interface EventMessage {
  /** 真正处理这条事件的节点（向上找到的有 handler 的祖先）。 */
  nodeId: Id;
  /** 最初被点中的节点；可能和 nodeId 不同。 */
  targetId?: Id;
  /** 事件来自集合实例时，最近一层集合节点的 id；target 不在集合实例内时不出现。 */
  collectionId?: Id;
  /** 事件来自集合实例时，该实例的稳定条目 key（collection.key 的值，不是下标）。 */
  itemKey?: string;
  type: string;
  action: string;
  value?: string;
  /** true 时宿主会对原始 DOM 事件调 preventDefault */
  prevent?: boolean;
  /** 事件的结构化、可序列化载荷；字段随事件类型而变 */
  payload?: EventPayload;
}

/** 浏览器视口。SDK 可能跑在 Node 里，服务端只能靠引擎回传这一段。 */
export interface EventPayload {
  key?: string;
  code?: string;
  repeat?: boolean;
  isComposing?: boolean;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  clientX?: number;
  clientY?: number;
  button?: number;
  buttons?: number;
  pointerType?: string;
  /** 事件 relatedTarget 映射到的树内节点 id；找不到或不在本树内时不出现 */
  relatedTargetId?: string;
  deltaX?: number;
  deltaY?: number;
  value?: string;
  checked?: boolean;
  data?: string;
  scrollTop?: number;
  scrollLeft?: number;
  propertyName?: string;
  animationName?: string;
  elapsedTime?: number;
}

/** 树里 on 允许的事件名；宿主接线、校验和文档共用这一张表。 */
export const EVENT_TYPES = [
  "click",
  "dblclick",
  "contextmenu",
  "input",
  "change",
  "submit",
  "reset",
  "keydown",
  "keyup",
  "focusin",
  "focusout",
  "pointerdown",
  "pointerup",
  "pointermove",
  "pointercancel",
  "pointerenter",
  "pointerleave",
  "wheel",
  "mouseenter",
  "mouseleave",
  "compositionstart",
  "compositionupdate",
  "compositionend",
  "scroll",
  "load",
  "error",
  "animationend",
  "transitionend",
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export interface ViewportInfo {
  width: number;
  height: number;
  dpr: number;
  orientation: "portrait" | "landscape";
}

export type InboundMessage =
  | { t: "install"; doc: TreeDocument; base?: number }
  | { t: "replace"; at: Id; node: Node; base?: number }
  | { t: "insert"; parent: Id; node: Node; before?: Id; base?: number }
  | { t: "patch"; at: Id; set: Record<string, unknown>; unset?: string[]; base?: number }
  | { t: "remove"; at: Id; base?: number }
  | { t: "move"; at: Id; parent: Id; order?: number; before?: Id; base?: number }
  | { t: "data"; patch: Record<string, unknown>; base?: number }
  | { t: "activate"; page: Id; base?: number }
  | { t: "focus"; at: Id; base?: number }
  | { t: "scrollTo"; at: Id; x: number; y: number; base?: number };

export type OutboundMessage =
  | { t: "version"; v: number }
  | ({ t: "viewport" } & ViewportInfo)
  | ({ t: "event" } & EventMessage)
  | { t: "fault"; code: string; message: string }
  | { t: "resync"; expect: number }
  | { t: "geometry"; nodeId: Id; x: number; y: number; width: number; height: number };
