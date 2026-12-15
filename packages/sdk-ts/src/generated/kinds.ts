// 本文件由 tools/gen-kinds.mjs 从 schema/tree/kinds.json 生成，不要手改。

/** 引擎自带实现的 kind */
export const CORE_KIND_NAMES = [
  "app",
  "button",
  "checkbox",
  "column",
  "grid",
  "image",
  "input",
  "link",
  "list",
  "modal",
  "radio",
  "row",
  "select",
  "spinner",
  "tab",
  "tabs",
  "text",
  "textarea",
] as const;

/** 基础组件包实现的 kind */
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

/** 全部 kind：核心 + 基础 */
export const KIND_NAMES = [
  "app",
  "button",
  "card",
  "checkbox",
  "column",
  "date",
  "drawer",
  "grid",
  "image",
  "input",
  "item",
  "link",
  "list",
  "modal",
  "panel",
  "popover",
  "radio",
  "row",
  "select",
  "skeleton",
  "spinner",
  "split",
  "tab",
  "table",
  "tabs",
  "text",
  "textarea",
  "toast",
] as const;

export type KindName = (typeof KIND_NAMES)[number];

export type CoreKindName = (typeof CORE_KIND_NAMES)[number];
export type BasicKindName = (typeof BASIC_KIND_NAMES)[number];

export type SettingType = "string" | "boolean" | "integer" | "options" | "rows";

/** 下拉选项：label 可省，省了就用 value 当显示文字 */
export interface SelectOption {
  value: string;
  label?: string;
}

export interface KindSettingsMap {
  app: Record<never, never>;
  button: {
    text?: string;
    variant?: string;
    disabled?: boolean;
  };
  card: {
    title?: string;
    meta?: string;
    text?: string;
  };
  checkbox: {
    label?: string;
    checked?: boolean;
    disabled?: boolean;
  };
  column: Record<never, never>;
  date: {
    label?: string;
    value?: string;
    min?: string;
    max?: string;
    name?: string;
    disabled?: boolean;
    required?: boolean;
    readonly?: boolean;
  };
  drawer: {
    open?: boolean;
    title?: string;
    side?: string;
  };
  grid: {
    columns?: string;
    rows?: string;
    areas?: string;
    auto_flow?: string;
    auto_rows?: string;
    auto_columns?: string;
  };
  image: {
    src?: string;
    alt?: string;
    fit?: string;
    srcset?: string;
    sizes?: string;
    loading?: string;
    decoding?: string;
    fetch_priority?: string;
    width?: number;
    height?: number;
  };
  input: {
    placeholder?: string;
    value?: string;
    type?: string;
    disabled?: boolean;
    name?: string;
    autocomplete?: string;
    required?: boolean;
    readonly?: boolean;
    minlength?: number;
    maxlength?: number;
    pattern?: string;
  };
  item: {
    title?: string;
    meta?: string;
  };
  link: {
    text?: string;
    href?: string;
    external?: boolean;
  };
  list: Record<never, never>;
  modal: {
    open?: boolean;
  };
  panel: Record<never, never>;
  popover: {
    label?: string;
    open?: boolean;
  };
  radio: {
    label?: string;
    value?: string;
    options?: SelectOption[];
    disabled?: boolean;
  };
  row: {
    spread?: boolean;
  };
  select: {
    value?: string;
    options?: SelectOption[];
    disabled?: boolean;
    name?: string;
    autocomplete?: string;
    required?: boolean;
  };
  skeleton: {
    variant?: string;
    lines?: number;
    animated?: boolean;
  };
  spinner: {
    label?: string;
  };
  split: Record<never, never>;
  tab: {
    label?: string;
    selected?: boolean;
    controls?: string;
  };
  table: {
    caption?: string;
    columns?: SelectOption[];
    rows?: string[][];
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
    disabled?: boolean;
    name?: string;
    autocomplete?: string;
    required?: boolean;
    readonly?: boolean;
    minlength?: number;
    maxlength?: number;
  };
  toast: {
    text?: string;
    tone?: string;
  };
}

export type SettingsOf<K extends KindName> = KindSettingsMap[K];

/** 每个 kind 允许的字段与类型（含基础组件包），运行时校验也用这份 */
export const KIND_FIELDS: Record<string, Record<string, SettingType>> = {
  app: {  },
  button: { text: "string", variant: "string", disabled: "boolean" },
  card: { title: "string", meta: "string", text: "string" },
  checkbox: { label: "string", checked: "boolean", disabled: "boolean" },
  column: {  },
  date: { label: "string", value: "string", min: "string", max: "string", name: "string", disabled: "boolean", required: "boolean", readonly: "boolean" },
  drawer: { open: "boolean", title: "string", side: "string" },
  grid: { columns: "string", rows: "string", areas: "string", auto_flow: "string", auto_rows: "string", auto_columns: "string" },
  image: { src: "string", alt: "string", fit: "string", srcset: "string", sizes: "string", loading: "string", decoding: "string", fetch_priority: "string", width: "integer", height: "integer" },
  input: { placeholder: "string", value: "string", type: "string", disabled: "boolean", name: "string", autocomplete: "string", required: "boolean", readonly: "boolean", minlength: "integer", maxlength: "integer", pattern: "string" },
  item: { title: "string", meta: "string" },
  link: { text: "string", href: "string", external: "boolean" },
  list: {  },
  modal: { open: "boolean" },
  panel: {  },
  popover: { label: "string", open: "boolean" },
  radio: { label: "string", value: "string", options: "options", disabled: "boolean" },
  row: { spread: "boolean" },
  select: { value: "string", options: "options", disabled: "boolean", name: "string", autocomplete: "string", required: "boolean" },
  skeleton: { variant: "string", lines: "integer", animated: "boolean" },
  spinner: { label: "string" },
  split: {  },
  tab: { label: "string", selected: "boolean", controls: "string" },
  table: { caption: "string", columns: "options", rows: "rows" },
  tabs: {  },
  text: { text: "string", kind: "string" },
  textarea: { placeholder: "string", value: "string", rows: "integer", disabled: "boolean", name: "string", autocomplete: "string", required: "boolean", readonly: "boolean", minlength: "integer", maxlength: "integer" },
  toast: { text: "string", tone: "string" },
};

