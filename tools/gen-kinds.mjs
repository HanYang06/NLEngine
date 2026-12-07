import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

// 组件清单只有一个来源：schema/tree/kinds.json。
// 引擎和 SDK 都从它生成，谁都不许手写第二份。

const SRC = "schema/tree/kinds.json";
const OUT_ENGINE = "packages/engine/src/generated/kinds.ts";
const OUT_SDK = "packages/sdk-ts/src/generated/kinds.ts";
const OUT_BUILDERS = "packages/sdk-ts/src/generated/builders.ts";

const raw = JSON.parse(readFileSync(SRC, "utf8"));
const kinds = raw.kinds ?? {};
const names = Object.keys(kinds).sort();

const TYPES = new Set(["string", "boolean", "integer"]);
const tsType = (t) => (t === "integer" ? "number" : t === "string" ? "string" : "boolean");

const problems = [];
for (const [name, fields] of Object.entries(kinds)) {
  if (!/^[a-z][a-z0-9_]*$/.test(name)) problems.push("kind 名字不合规: " + name);
  for (const [field, t] of Object.entries(fields)) {
    if (!TYPES.has(t)) problems.push(name + "." + field + " 的类型 " + t + " 不认识");
    if (!/^[a-z][a-z0-9_]*$/.test(field)) problems.push(name + "." + field + " 字段名不合规");
  }
}
if (problems.length) {
  console.error("kinds.json 有问题:\n  " + problems.join("\n  "));
  process.exit(1);
}

const lines = [];
lines.push("// 本文件由 tools/gen-kinds.mjs 从 " + SRC + " 生成，不要手改。");
lines.push("");
lines.push("export const KIND_NAMES = [");
for (const n of names) lines.push('  "' + n + '",');
lines.push("] as const;");
lines.push("");
lines.push("export type KindName = (typeof KIND_NAMES)[number];");
lines.push("");
lines.push('export type SettingType = "string" | "boolean" | "integer";');
lines.push("");
lines.push("export interface KindSettingsMap {");
for (const n of names) {
  const fields = kinds[n];
  const entries = Object.entries(fields);
  if (entries.length === 0) {
    lines.push("  " + n + ": Record<string, never>;");
    continue;
  }
  lines.push("  " + n + ": {");
  for (const [f, t] of entries) lines.push("    " + f + "?: " + tsType(t) + ";");
  lines.push("  };");
}
lines.push("}");
lines.push("");
lines.push("export type SettingsOf<K extends KindName> = KindSettingsMap[K];");
lines.push("");
lines.push("/** 每个 kind 允许的字段与类型，运行时校验也用这份 */");
lines.push("export const KIND_FIELDS: Record<KindName, Record<string, SettingType>> = {");
for (const n of names) {
  const entries = Object.entries(kinds[n]);
  const body = entries.map(([f, t]) => f + ': "' + t + '"').join(", ");
  lines.push("  " + n + ": { " + body + " },");
}
lines.push("};");
lines.push("");

const text = lines.join("\n") + "\n";

// SDK 的 per-kind 构建器：sdk.button({ text: "保存" })
const b = [];
b.push("// 本文件由 tools/gen-kinds.mjs 从 " + SRC + " 生成，不要手改。");
b.push("");
b.push('import type { NodeInit, SdkNode } from "../index.js";');
b.push("");
b.push("export const BUILDER_NAMES = [");
for (const n of names) b.push('  "' + n + '",');
b.push("] as const;");
b.push("");
b.push("/** 每种 kind 一个方法，参数和 settings 都带类型 */");
b.push("export interface SdkBuilders {");
for (const n of names) {
  b.push("  " + n + '(init?: NodeInit<"' + n + '">): SdkNode;');
}
b.push("}");
b.push("");
b.push("/** 把这些方法挂到 Sdk.prototype 上 */");
b.push("export function installBuilders(proto: Record<string, unknown>, names: readonly string[]): void {");
b.push("  for (const name of names) {");
b.push('    if (typeof proto[name] === "function") continue;');
b.push("    Object.defineProperty(proto, name, {");
b.push("      value: function (this: { node: (k: string, i?: unknown) => SdkNode }, init?: unknown) {");
b.push("        return this.node(name, init ?? {});");
b.push("      },");
b.push("      writable: true,");
b.push("      configurable: true,");
b.push("    });");
b.push("  }");
b.push("}");
b.push("");
const buildersText = b.join("\n");
for (const out of [OUT_ENGINE, OUT_SDK]) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text, "utf8");
}
writeFileSync(OUT_BUILDERS, buildersText, "utf8");
console.log("生成 " + names.length + " 个 kind -> " + OUT_ENGINE + " / " + OUT_SDK + " / " + OUT_BUILDERS);
