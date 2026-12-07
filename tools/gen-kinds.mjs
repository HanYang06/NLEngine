import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

// 组件清单只有一个来源：schema/tree/kinds.json。
// 引擎和 SDK 都从它生成，谁都不许手写第二份。

const SRC = "schema/tree/kinds.json";
const OUT_ENGINE = "packages/engine/src/generated/kinds.ts";
const OUT_SDK = "packages/sdk-ts/src/generated/kinds.ts";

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
for (const out of [OUT_ENGINE, OUT_SDK]) {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text, "utf8");
}
console.log("生成 " + names.length + " 个 kind -> " + OUT_ENGINE + " / " + OUT_SDK);
