// 本文件由 tools/gen-kinds.mjs 从 schema/tree/kinds.json 生成，不要手改。

/** 引擎自带实现的 kind */
export const CORE_KIND_NAMES = [
  "app",
  "button",
  "checkbox",
  "column",
  "input",
  "list",
  "modal",
  "row",
  "select",
  "tab",
  "tabs",
  "text",
  "textarea",
] as const;

/** 基础组件包实现的 kind */
export const BASIC_KIND_NAMES = [
  "card",
  "item",
  "panel",
  "split",
] as const;

/** 全部 kind：核心 + 基础 */
export const KIND_NAMES = [
  "app",
  "button",
  "card",
  "checkbox",
  "column",
  "input",
  "item",
  "list",
  "modal",
  "panel",
  "row",
  "select",
  "split",
  "tab",
  "tabs",
  "text",
  "textarea",
] as const;

export type KindName = (typeof KIND_NAMES)[number];

export type CoreKindName = (typeof CORE_KIND_NAMES)[number];
export type BasicKindName = (typeof BASIC_KIND_NAMES)[number];

export type SettingType = "string" | "boolean" | "integer" | "options";

/** 下拉选项：label 可省，省了就用 value 当显示文字 */
export interface SelectOption {
  value: string;
  label?: string;
}

export interface KindSettingsMap {
  app: {
    name?: string;
    version?: string;
  };
  button: {
    text?: string;
    variant?: string;
  };
  card: {
    title?: string;
    meta?: string;
    text?: string;
  };
  checkbox: {
    label?: string;
    checked?: boolean;
  };
  column: Record<never, never>;
  input: {
    placeholder?: string;
    value?: string;
  };
  item: {
    title?: string;
    meta?: string;
  };
  list: Record<never, never>;
  modal: {
    open?: boolean;
  };
  panel: Record<never, never>;
  row: {
    spread?: boolean;
  };
  select: {
    value?: string;
    options?: SelectOption[];
  };
  split: Record<never, never>;
  tab: {
    label?: string;
    selected?: boolean;
    controls?: string;
  };
  tabs: Record<never, never>;
  text: {
    text?: string;
    kind?: string;
  };
  textarea: {
    placeholder?: string;
    value?: string;
    rows?: number;
  };
}

export type SettingsOf<K extends KindName> = KindSettingsMap[K];

/** 每个 kind 允许的字段与类型（含基础组件包），运行时校验也用这份 */
export const KIND_FIELDS: Record<string, Record<string, SettingType>> = {
  app: { name: "string", version: "string" },
  button: { text: "string", variant: "string" },
  card: { title: "string", meta: "string", text: "string" },
  checkbox: { label: "string", checked: "boolean" },
  column: {  },
  input: { placeholder: "string", value: "string" },
  item: { title: "string", meta: "string" },
  list: {  },
  modal: { open: "boolean" },
  panel: {  },
  row: { spread: "boolean" },
  select: { value: "string", options: "options" },
  split: {  },
  tab: { label: "string", selected: "boolean", controls: "string" },
  tabs: {  },
  text: { text: "string", kind: "string" },
  textarea: { placeholder: "string", value: "string", rows: "integer" },
};

