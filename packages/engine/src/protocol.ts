import type { Id, Node, TreeDocument } from "./types.js";

/** 外面发给引擎的：四种更新 + 换页。base 是"我以为你停在第几版"。 */
export type InboundMessage =
  | { t: "install"; doc: TreeDocument; base?: number }
  | { t: "replace"; at: Id; node: Node; base?: number }
  | { t: "patch"; at: Id; set: Record<string, unknown>; unset?: string[]; base?: number }
  | { t: "remove"; at: Id; base?: number }
  | { t: "move"; at: Id; parent: Id; order?: number; base?: number }
  | { t: "data"; patch: Record<string, unknown>; base?: number }
  | { t: "activate"; page: Id; base?: number };

/** 引擎发出去的：版本、事件、出错、要求重来。 */
export type OutboundMessage =
  | { t: "version"; v: number }
  | { t: "event"; nodeId: Id; action: string; value?: string }
  | { t: "fault"; code: string; message: string }
  /** 版本对不上：让外面按它手上的版本重发（回退阶梯的第一级） */
  | { t: "resync"; expect: number }
  /** 几何回流：滚动/尺寸变了。窗口化就靠它 */
  | { t: "geometry"; nodeId: Id; x: number; y: number; width: number; height: number };
