// 本文件由 tools/gen-kinds.mjs 从 schema/tree/kinds.json 生成，不要手改。

export const KIND_NAMES = [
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

export type KindName = (typeof KIND_NAMES)[number];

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
  checkbox: {
    label?: string;
    checked?: boolean;
  };
  column: Record<never, never>;
  input: {
    placeholder?: string;
    value?: string;
  };
  list: Record<never, never>;
  modal: {
    open?: boolean;
  };
  row: {
    spread?: boolean;
  };
  select: {
    value?: string;
    options?: SelectOption[];
  };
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

/** 每个核心 kind 允许的字段与类型，运行时校验也用这份 */
export const KIND_FIELDS: Record<string, Record<string, SettingType>> = {
  app: { name: "string", version: "string" },
  button: { text: "string", variant: "string" },
  checkbox: { label: "string", checked: "boolean" },
  column: {  },
  input: { placeholder: "string", value: "string" },
  list: {  },
  modal: { open: "boolean" },
  row: { spread: "boolean" },
  select: { value: "string", options: "options" },
  tab: { label: "string", selected: "boolean", controls: "string" },
  tabs: {  },
  text: { text: "string", kind: "string" },
  textarea: { placeholder: "string", value: "string", rows: "integer" },
};

