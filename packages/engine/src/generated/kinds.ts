// 本文件由 tools/gen-kinds.mjs 从 schema/tree/kinds.json 生成，不要手改。

export const KIND_NAMES = [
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

export type KindName = (typeof KIND_NAMES)[number];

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
  checkbox: {
    label?: string;
    checked?: boolean;
    disabled?: boolean;
  };
  column: Record<never, never>;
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
  link: {
    text?: string;
    href?: string;
    external?: boolean;
  };
  list: Record<never, never>;
  modal: {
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
  spinner: {
    label?: string;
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
    disabled?: boolean;
    name?: string;
    autocomplete?: string;
    required?: boolean;
    readonly?: boolean;
    minlength?: number;
    maxlength?: number;
  };
}

export type SettingsOf<K extends KindName> = KindSettingsMap[K];

/** 每个核心 kind 允许的字段与类型，运行时校验也用这份 */
export const KIND_FIELDS: Record<string, Record<string, SettingType>> = {
  app: {  },
  button: { text: "string", variant: "string", disabled: "boolean" },
  checkbox: { label: "string", checked: "boolean", disabled: "boolean" },
  column: {  },
  grid: { columns: "string", rows: "string", areas: "string", auto_flow: "string", auto_rows: "string", auto_columns: "string" },
  image: { src: "string", alt: "string", fit: "string", srcset: "string", sizes: "string", loading: "string", decoding: "string", fetch_priority: "string", width: "integer", height: "integer" },
  input: { placeholder: "string", value: "string", type: "string", disabled: "boolean", name: "string", autocomplete: "string", required: "boolean", readonly: "boolean", minlength: "integer", maxlength: "integer", pattern: "string" },
  link: { text: "string", href: "string", external: "boolean" },
  list: {  },
  modal: { open: "boolean" },
  radio: { label: "string", value: "string", options: "options", disabled: "boolean" },
  row: { spread: "boolean" },
  select: { value: "string", options: "options", disabled: "boolean", name: "string", autocomplete: "string", required: "boolean" },
  spinner: { label: "string" },
  tab: { label: "string", selected: "boolean", controls: "string" },
  tabs: {  },
  text: { text: "string", kind: "string" },
  textarea: { placeholder: "string", value: "string", rows: "integer", disabled: "boolean", name: "string", autocomplete: "string", required: "boolean", readonly: "boolean", minlength: "integer", maxlength: "integer" },
};

