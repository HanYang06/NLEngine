import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// 组件契约只有一个来源：schema/tree/kinds.json。
//   core  —— 引擎自带实现
//   basic —— @hanyang06/components-basic 实现
// 生成五份产物：引擎（core）、SDK（core + basic）、SDK 构建器（全部）、基础组件包（basic）、Python 构建器（全部）。

const SRC = "schema/tree/kinds.json";
const OUT_ENGINE = "packages/engine/src/generated/kinds.ts";
const OUT_SDK = "packages/sdk-ts/src/generated/kinds.ts";
const OUT_BUILDERS = "packages/sdk-ts/src/generated/builders.ts";
const OUT_BASIC = "packages/components-basic/src/generated/kinds.ts";
const OUT_PY_BUILDERS = "packages/sdk-py/src/nl_sdk/_builders.py";

const raw = JSON.parse(readFileSync(SRC, "utf8"));
const core = raw.core ?? {};
const basic = raw.basic ?? {};
const HEADER = "// 本文件由 tools/gen-kinds.mjs 从 " + SRC + " 生成，不要手改。";

const TYPES = new Set(["string", "boolean", "integer", "options", "rows"]);
const tsType = (t) =>
  t === "integer"
    ? "number"
    : t === "options"
      ? "SelectOption[]"
      : t === "rows"
        ? "string[][]"
        : t === "string"
          ? "string"
          : "boolean";
const settingsType = (t) =>
  t === "integer"
    ? '"integer"'
    : t === "options"
      ? '"options"'
      : t === "rows"
        ? '"rows"'
        : t === "string"
          ? '"string"'
          : '"boolean"';
/** options 字段的 TS 结构；只有用到 options 的产物里才声明 */
const OPTION_TYPE = [
  "/** 下拉选项：label 可省，省了就用 value 当显示文字 */",
  "export interface SelectOption {",
  "  value: string;",
  "  label?: string;",
  "}",
  "",
];
const usesOptions = (kinds) =>
  Object.values(kinds).some((fields) => Object.values(fields).includes("options"));

const problems = [];
function check(section, kinds) {
  for (const [name, fields] of Object.entries(kinds)) {
    if (!/^[a-z][a-z0-9_]*$/.test(name)) problems.push(section + " 的 kind 名字不合规: " + name);
    for (const [field, type] of Object.entries(fields)) {
      if (!TYPES.has(type)) problems.push(name + "." + field + " 的类型 " + type + " 不认识");
      if (!/^[a-z][a-z0-9_]*$/.test(field)) problems.push(name + "." + field + " 字段名不合规");
    }
  }
}
check("core", core);
check("basic", basic);
for (const name of Object.keys(core)) {
  if (name in basic) problems.push("core 和 basic 都声明了 kind: " + name);
}
if (problems.length) {
  console.error("kinds.json 有问题:\n  " + problems.join("\n  "));
  process.exit(1);
}

const sorted = (kinds) => Object.keys(kinds).sort();
const coreNames = sorted(core);
const basicNames = sorted(basic);
const allNames = [...new Set([...coreNames, ...basicNames])].sort();

const settingsMap = (lines, names, kinds) => {
  lines.push("export interface KindSettingsMap {");
  for (const name of names) {
    const entries = Object.entries(kinds[name]);
    if (entries.length === 0) {
      lines.push("  " + name + ": Record<never, never>;");
      continue;
    }
    lines.push("  " + name + ": {");
    for (const [field, type] of entries) lines.push("    " + field + "?: " + tsType(type) + ";");
    lines.push("  };");
  }
  lines.push("}");
  lines.push("");
};

const fieldsMap = (lines, typeName, names, kinds) => {
  lines.push("export const " + typeName + ": Record<string, Record<string, SettingType>> = {");
  for (const name of names) {
    const body = Object.entries(kinds[name])
      .map(([field, type]) => field + ": " + settingsType(type))
      .join(", ");
    lines.push("  " + name + ": { " + body + " },");
  }
  lines.push("};");
  lines.push("");
};

// ---------------- 引擎：只认 core ----------------
const engineLines = [];
engineLines.push(HEADER, "");
engineLines.push("export const KIND_NAMES = [");
for (const name of coreNames) engineLines.push('  "' + name + '",');
engineLines.push("] as const;", "");
engineLines.push("export type KindName = (typeof KIND_NAMES)[number];", "");
engineLines.push('export type SettingType = "string" | "boolean" | "integer" | "options" | "rows";', "");
if (usesOptions(core)) engineLines.push(...OPTION_TYPE);
settingsMap(engineLines, coreNames, core);
engineLines.push("export type SettingsOf<K extends KindName> = KindSettingsMap[K];", "");
engineLines.push("/** 每个核心 kind 允许的字段与类型，运行时校验也用这份 */");
fieldsMap(engineLines, "KIND_FIELDS", coreNames, core);

// ---------------- SDK：core + basic ----------------
const sdkLines = [];
sdkLines.push(HEADER, "");
sdkLines.push("/** 引擎自带实现的 kind */");
sdkLines.push("export const CORE_KIND_NAMES = [");
for (const name of coreNames) sdkLines.push('  "' + name + '",');
sdkLines.push("] as const;", "");
sdkLines.push("/** 基础组件包实现的 kind */");
sdkLines.push("export const BASIC_KIND_NAMES = [");
for (const name of basicNames) sdkLines.push('  "' + name + '",');
sdkLines.push("] as const;", "");
sdkLines.push("/** 全部 kind：核心 + 基础 */");
sdkLines.push("export const KIND_NAMES = [");
for (const name of allNames) sdkLines.push('  "' + name + '",');
sdkLines.push("] as const;", "");
sdkLines.push("export type KindName = (typeof KIND_NAMES)[number];", "");
sdkLines.push("export type CoreKindName = (typeof CORE_KIND_NAMES)[number];");
sdkLines.push("export type BasicKindName = (typeof BASIC_KIND_NAMES)[number];", "");
sdkLines.push('export type SettingType = "string" | "boolean" | "integer" | "options" | "rows";', "");
if (usesOptions({ ...core, ...basic })) sdkLines.push(...OPTION_TYPE);
settingsMap(sdkLines, allNames, { ...core, ...basic });
sdkLines.push("export type SettingsOf<K extends KindName> = KindSettingsMap[K];", "");
sdkLines.push("/** 每个 kind 允许的字段与类型（含基础组件包），运行时校验也用这份 */");
fieldsMap(sdkLines, "KIND_FIELDS", allNames, { ...core, ...basic });

// ---------------- 基础组件包：只认 basic ----------------
const basicLines = [];
basicLines.push(HEADER, "");
basicLines.push("export const BASIC_KIND_NAMES = [");
for (const name of basicNames) basicLines.push('  "' + name + '",');
basicLines.push("] as const;", "");
basicLines.push("export type BasicKindName = (typeof BASIC_KIND_NAMES)[number];", "");
basicLines.push('export type SettingType = "string" | "boolean" | "integer" | "options" | "rows";', "");
basicLines.push("/** 基础组件的字段契约；defineKind 直接用它，不要另抄一份 */");
fieldsMap(basicLines, "BASIC_KIND_FIELDS", basicNames, basic);

// ---------------- SDK 的 per-kind 构建器：全部 ----------------
const builderLines = [];
builderLines.push(HEADER, "");
builderLines.push('import type { NodeInit, SdkNode } from "../index.js";', "");
builderLines.push("export const BUILDER_NAMES = [");
for (const name of allNames) builderLines.push('  "' + name + '",');
builderLines.push("] as const;", "");
builderLines.push("/** 每种 kind 一个方法（含基础组件包），参数和 settings 都带类型 */");
builderLines.push("export interface SdkBuilders {");
for (const name of allNames) builderLines.push("  " + name + '(init?: NodeInit<"' + name + '">): SdkNode;');
builderLines.push("}", "");
builderLines.push("/** 把这些方法挂到 Sdk.prototype 上 */");
builderLines.push(
  "export function installBuilders(proto: Record<string, unknown>, names: readonly string[]): void {",
);
builderLines.push("  for (const name of names) {");
builderLines.push('    if (typeof proto[name] === "function") continue;');
builderLines.push("    Object.defineProperty(proto, name, {");
builderLines.push(
  "      value: function (this: { node: (k: string, i?: unknown) => SdkNode }, init?: unknown) {",
);
builderLines.push("        return this.node(name, init ?? {});");
builderLines.push("      },");
builderLines.push("      writable: true,");
builderLines.push("      configurable: true,");
builderLines.push("    });");
builderLines.push("  }");
builderLines.push("}", "");

// ---------------- Python SDK 的 per-kind 构建器：全部 ----------------
const pyBuilderLines = [];
pyBuilderLines.push("# 本文件由 tools/gen-kinds.mjs 从 " + SRC + " 生成，不要手改。", "");
pyBuilderLines.push("from typing import Any", "");
pyBuilderLines.push("BUILDER_NAMES: tuple[str, ...] = (");
for (const name of allNames) pyBuilderLines.push('    "' + name + '",');
pyBuilderLines.push(")", "");
pyBuilderLines.push("# 每种 kind 一个方法（含基础组件包）；Sdk 继承它并实现 node()。");
pyBuilderLines.push("class SdkBuildersMixin:");
pyBuilderLines.push("    def node(self, _kind: str, /, **init: Any) -> dict[str, Any]:");
pyBuilderLines.push("        raise NotImplementedError");
pyBuilderLines.push("");
for (const name of allNames) {
  pyBuilderLines.push("    def " + name + "(self, /, **init: Any) -> dict[str, Any]:");
  pyBuilderLines.push('        """造一个 `' + name + '` 节点；settings 字段平铺在关键字参数里。"""');
  pyBuilderLines.push('        return self.node("' + name + '", **init)');
  pyBuilderLines.push("");
}

const outputs = [
  [OUT_ENGINE, engineLines.join("\n") + "\n"],
  [OUT_SDK, sdkLines.join("\n") + "\n"],
  [OUT_BUILDERS, builderLines.join("\n")],
  [OUT_BASIC, basicLines.join("\n") + "\n"],
  [OUT_PY_BUILDERS, pyBuilderLines.join("\n") + "\n"],
];
for (const [path, text] of outputs) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, "utf8");
}
console.log(
  "生成 " +
    coreNames.length +
    " 个核心 + " +
    basicNames.length +
    " 个基础 kind -> " +
    outputs.map(([p]) => p).join(" / "),
);
