// 本文件由 tools/gen-kinds.mjs 从 schema/tree/kinds.json 生成，不要手改。

export const BASIC_KIND_NAMES = [
  "card",
  "date",
  "drawer",
  "item",
  "panel",
  "popover",
  "skeleton",
  "split",
  "table",
  "toast",
] as const;

export type BasicKindName = (typeof BASIC_KIND_NAMES)[number];

export type SettingType = "string" | "boolean" | "integer" | "options" | "rows";

/** 基础组件的字段契约；defineKind 直接用它，不要另抄一份 */
export const BASIC_KIND_FIELDS: Record<string, Record<string, SettingType>> = {
  card: { title: "string", meta: "string", text: "string" },
  date: { label: "string", value: "string", min: "string", max: "string", name: "string", disabled: "boolean", required: "boolean", readonly: "boolean" },
  drawer: { open: "boolean", title: "string", side: "string" },
  item: { title: "string", meta: "string" },
  panel: {  },
  popover: { label: "string", open: "boolean" },
  skeleton: { variant: "string", lines: "integer", animated: "boolean" },
  split: {  },
  table: { caption: "string", columns: "options", rows: "rows" },
  toast: { text: "string", tone: "string" },
};

