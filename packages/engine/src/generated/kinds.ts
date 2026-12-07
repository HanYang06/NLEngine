// 本文件由 tools/gen-kinds.mjs 从 schema/tree/kinds.json 生成，不要手改。

export const KIND_NAMES = [
  "app",
  "button",
  "card",
  "column",
  "input",
  "item",
  "list",
  "panel",
  "row",
  "split",
  "text",
] as const;

export type KindName = (typeof KIND_NAMES)[number];

export type SettingType = "string" | "boolean" | "integer";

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
  column: Record<string, never>;
  input: {
    placeholder?: string;
    value?: string;
  };
  item: {
    title?: string;
    meta?: string;
  };
  list: Record<string, never>;
  panel: Record<string, never>;
  row: {
    spread?: boolean;
  };
  split: Record<string, never>;
  text: {
    text?: string;
    kind?: string;
  };
}

export type SettingsOf<K extends KindName> = KindSettingsMap[K];

/** 每个 kind 允许的字段与类型，运行时校验也用这份 */
export const KIND_FIELDS: Record<KindName, Record<string, SettingType>> = {
  app: { name: "string", version: "string" },
  button: { text: "string", variant: "string" },
  card: { title: "string", meta: "string", text: "string" },
  column: {  },
  input: { placeholder: "string", value: "string" },
  item: { title: "string", meta: "string" },
  list: {  },
  panel: {  },
  row: { spread: "boolean" },
  split: {  },
  text: { text: "string", kind: "string" },
};

