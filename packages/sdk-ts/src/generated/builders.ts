// 本文件由 tools/gen-kinds.mjs 从 schema/tree/kinds.json 生成，不要手改。

import type { NodeInit, SdkNode } from "../index.js";

export const BUILDER_NAMES = [
  "app",
  "button",
  "column",
  "input",
  "list",
  "row",
  "text",
] as const;

/** 每种 kind 一个方法，参数和 settings 都带类型 */
export interface SdkBuilders {
  app(init?: NodeInit<"app">): SdkNode;
  button(init?: NodeInit<"button">): SdkNode;
  column(init?: NodeInit<"column">): SdkNode;
  input(init?: NodeInit<"input">): SdkNode;
  list(init?: NodeInit<"list">): SdkNode;
  row(init?: NodeInit<"row">): SdkNode;
  text(init?: NodeInit<"text">): SdkNode;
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
