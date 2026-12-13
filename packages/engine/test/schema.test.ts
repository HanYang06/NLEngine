import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";

// 重置后的树格式必须自洽：例子全部合法，否则 schema 和样本各说各话。
const SCHEMA = JSON.parse(readFileSync("schema/tree/tree.schema.json", "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validate = ajv.compile(SCHEMA);

const exampleDir = "schema/tree/example";

describe("树格式", () => {
  for (const file of readdirSync(exampleDir)) {
    it("例子合法：" + file, () => {
      const doc = JSON.parse(readFileSync(join(exampleDir, file), "utf8"));
      const ok = validate(doc);
      expect(validate.errors ?? [], JSON.stringify(validate.errors ?? [])).toEqual([]);
      expect(ok).toBe(true);
    });
  }

  it("带契约外字段的节点会被 schema 拒绝", () => {
    const bad = { id: "0".repeat(16), kind: "column", nope: 1 };
    expect(validate(bad)).toBe(false);
  });

  it("id 必须是 16 位小写十六进制", () => {
    expect(validate({ id: "ABC", kind: "column" })).toBe(false);
    expect(validate({ id: "a".repeat(16), kind: "column" })).toBe(true);
  });
});
