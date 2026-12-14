// 本文件由 tools/gen-kinds.mjs 从 schema/tree/kinds.json 生成，不要手改。

import type { NodeInit, SdkNode } from "../index.js";

export const BUILDER_NAMES = [
  "app",
  "button",
  "card",
  "checkbox",
  "column",
  "grid",
  "image",
  "input",
  "item",
  "link",
  "list",
  "modal",
  "panel",
  "radio",
  "row",
  "select",
  "spinner",
  "split",
  "tab",
  "tabs",
  "text",
  "textarea",
] as const;

/** 每种 kind 一个方法（含基础组件包），参数和 settings 都带类型 */
export interface SdkBuilders {
  app(init?: NodeInit<"app">): SdkNode;
  button(init?: NodeInit<"button">): SdkNode;
  card(init?: NodeInit<"card">): SdkNode;
  checkbox(init?: NodeInit<"checkbox">): SdkNode;
  column(init?: NodeInit<"column">): SdkNode;
  grid(init?: NodeInit<"grid">): SdkNode;
  image(init?: NodeInit<"image">): SdkNode;
  input(init?: NodeInit<"input">): SdkNode;
  item(init?: NodeInit<"item">): SdkNode;
  link(init?: NodeInit<"link">): SdkNode;
  list(init?: NodeInit<"list">): SdkNode;
  modal(init?: NodeInit<"modal">): SdkNode;
  panel(init?: NodeInit<"panel">): SdkNode;
  radio(init?: NodeInit<"radio">): SdkNode;
  row(init?: NodeInit<"row">): SdkNode;
  select(init?: NodeInit<"select">): SdkNode;
  spinner(init?: NodeInit<"spinner">): SdkNode;
  split(init?: NodeInit<"split">): SdkNode;
  tab(init?: NodeInit<"tab">): SdkNode;
  tabs(init?: NodeInit<"tabs">): SdkNode;
  text(init?: NodeInit<"text">): SdkNode;
  textarea(init?: NodeInit<"textarea">): SdkNode;
}

/** 把这些方法挂到 Sdk.prototype 上 */
export function installBuilders(proto: Record<string, unknown>, names: readonly string[]): void {
  for (const name of names) {
    if (typeof proto[name] === "function") continue;
    Object.defineProperty(proto, name, {
      value: function (this: { node: (k: string, i?: unknown) => SdkNode }, init?: unknown) {
        return this.node(name, init ?? {});
      },
      writable: true,
      configurable: true,
    });
  }
}
