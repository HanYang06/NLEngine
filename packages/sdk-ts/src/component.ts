import type { Handle, ComponentIdentity } from "./handle.js";
import type { Ui } from "./ui.js";

/**
 * 组件定义：类似 class，本身不持有实例。
 * create(ui, props) 返回 Handle；子句柄就是 slot。
 */
export interface ComponentDefinition<P = unknown, H extends Handle = Handle> extends ComponentIdentity {
  readonly props?: unknown;
  readonly preview?: unknown;
  /** 对外暴露的子句柄名字；用于 registry / 文档 / 校验。 */
  readonly slots?: readonly string[];
  create(ui: Ui, props: P): H;
}

/** 绑定到某个 Ui 之后的组件工厂：const Card = ui.defineComponent(CardDef); const card = Card(); */
export interface ComponentFactory<P = unknown, H extends Handle = Handle> extends ComponentIdentity {
  (props?: P): H;
  readonly definition: ComponentDefinition<P, H>;
}

export function defineComponent<P, H extends Handle>(
  def: ComponentDefinition<P, H>,
): ComponentDefinition<P, H> {
  if (!def.name) throw new Error("组件必须有 name");
  if (!def.name.includes("/")) throw new Error("组件 name 必须带命名空间，例如 acme/card");
  if (typeof def.create !== "function") throw new Error("组件必须有 create(ui, props)");
  return def;
}
