// 本文件由 tools/gen-kinds.mjs 从 schema/tree/kinds.json 生成，不要手改。

export const KIND_NAMES = [
  "app",
  "button",
  "column",
  "input",
  "list",
  "row",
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
  column: Record<never, never>;
  input: {
    placeholder?: string;
    value?: string;
  };
  list: Record<never, never>;
  row: {
    spread?: boolean;
  };
  text: {
    text?: string;
    kind?: string;
  };
}

export type SettingsOf<K extends KindName> = KindSettingsMap[K];

/** 每个核心 kind 允许的字段与类型，运行时校验也用这份 */
export const KIND_FIELDS: Record<string, Record<string, SettingType>> = {
  app: { name: "string", version: "string" },
  button: { text: "string", variant: "string" },
  column: {  },
  input: { placeholder: "string", value: "string" },
  list: {  },
  row: { spread: "boolean" },
  text: { text: "string", kind: "string" },
};

