import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { Sdk } from "../../sdk-ts/src/index.ts";

// 重置后的树格式必须自洽：例子全部合法，否则 schema 和样本各说各话。
const SCHEMA = JSON.parse(readFileSync("schema/tree/tree.schema.json", "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validate = ajv.compile(SCHEMA);

const exampleDir = "schema/tree/example";
const invalidDir = "schema/tree/invalid";

describe("树格式", () => {
  for (const file of readdirSync(exampleDir)) {
    it("例子合法：" + file, () => {
      const doc = JSON.parse(readFileSync(join(exampleDir, file), "utf8"));
      const ok = validate(doc);
      expect(validate.errors ?? [], JSON.stringify(validate.errors ?? [])).toEqual([]);
      expect(ok).toBe(true);
    });
  }

  it("dir 受 schema 约束", () => {
    const base = { id: "a".repeat(16), kind: "column" };
    for (const dir of ["ltr", "rtl", "auto"]) expect(validate({ ...base, dir }), dir).toBe(true);
    expect(validate({ ...base, dir: "sideways" })).toBe(false);
  });

  it("带契约外字段的节点会被 schema 拒绝", () => {
    const bad = { id: "0".repeat(16), kind: "column", nope: 1 };
    expect(validate(bad)).toBe(false);
  });

  it("id 必须是 16 位小写十六进制", () => {
    expect(validate({ id: "ABC", kind: "column" })).toBe(false);
    expect(validate({ id: "a".repeat(16), kind: "column" })).toBe(true);
  });

  it("SDK 生成的文档能通过 schema（TS 类型与线格式不矛盾）", () => {
    let n = 0;
    const sdk = new Sdk({ newId: () => (++n).toString(16).padStart(16, "0") });
    const doc = sdk.document(sdk.app({ layout: [sdk.column({ layout: [sdk.text({ text: "hi" })] })] }), {
      pages: [],
      active: "",
      data: {},
    });
    expect(validate(doc), JSON.stringify(validate.errors ?? [])).toBe(true);
  });

  it("a11y 的扩展字段受 schema 约束", () => {
    const base = { id: "a".repeat(16), kind: "text" };
    expect(
      validate({
        ...base,
        a11y: { role: "status", labelledBy: "b".repeat(16), describedBy: "c".repeat(16), live: "polite" },
      }),
    ).toBe(true);
    expect(validate({ ...base, a11y: { live: "loud" } })).toBe(false);
  });

  it("a11y.tabIndex 受 schema 约束为整数", () => {
    const base = { id: "a".repeat(16), kind: "column" };
    expect(validate({ ...base, a11y: { tabIndex: 0 } })).toBe(true);
    expect(validate({ ...base, a11y: { tabIndex: -1 } })).toBe(true);
    expect(validate({ ...base, a11y: { tabIndex: 1.5 } })).toBe(false);
    expect(validate({ ...base, a11y: { tabIndex: "0" } })).toBe(false);
  });

  it("a11y.level 受 schema 约束为 1–6 的整数", () => {
    const base = { id: "a".repeat(16), kind: "text" };
    for (const level of [1, 2, 3, 4, 5, 6]) {
      expect(validate({ ...base, a11y: { role: "heading", level } }), String(level)).toBe(true);
    }
    for (const level of [0, 7, 1.5, "2"]) {
      expect(validate({ ...base, a11y: { role: "heading", level } }), String(level)).toBe(false);
    }
  });

  it("a11y 的 expanded/controls/current/hasPopup 受 schema 约束", () => {
    const base = { id: "a".repeat(16), kind: "button" };
    expect(
      validate({
        ...base,
        a11y: { expanded: false, controls: "b".repeat(16), current: "step", hasPopup: "dialog" },
      }),
    ).toBe(true);
    expect(validate({ ...base, a11y: { expanded: "false" } })).toBe(false);
    expect(validate({ ...base, a11y: { controls: "" } })).toBe(false);
    expect(validate({ ...base, a11y: { current: "today" } })).toBe(false);
    expect(validate({ ...base, a11y: { hasPopup: "tooltip" } })).toBe(false);
  });

  it("a11y 的 invalid/required/errormessage 受 schema 约束", () => {
    const base = { id: "a".repeat(16), kind: "input" };
    expect(
      validate({
        ...base,
        a11y: { invalid: true, required: false, errormessage: "b".repeat(16) },
      }),
    ).toBe(true);
    expect(validate({ ...base, a11y: { invalid: "true" } })).toBe(false);
    expect(validate({ ...base, a11y: { required: 1 } })).toBe(false);
    expect(validate({ ...base, a11y: { errormessage: "" } })).toBe(false);
  });

  // 非法样本必须真的非法：shape 类由 schema 兜住，semantic 类只保证文件在（没有语义校验器）。
  const manifest = JSON.parse(readFileSync(join(invalidDir, "manifest.json"), "utf8")) as Array<{
    file: string;
    scope: string;
  }>;
  for (const entry of manifest) {
    it("非法样本按约定失败：" + entry.file, () => {
      const path = join(invalidDir, entry.file);
      expect(existsSync(path), path + " 不存在").toBe(true);
      if (entry.scope !== "shape") return;
      const value = JSON.parse(readFileSync(path, "utf8"));
      expect(validate(value), entry.file + " 应该被 schema 拒绝").toBe(false);
    });
  }
});
