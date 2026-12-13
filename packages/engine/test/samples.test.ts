import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { basicKinds } from "../../components-basic/src/index.ts";
import { Engine } from "../src/engine.ts";
import type { TreeDocument } from "../src/types.ts";
import { FakeHost } from "./fake-host.ts";

const schema = JSON.parse(readFileSync("schema/tree/tree.schema.json", "utf8"));
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
const invalidDir = "schema/tree/invalid";
const exampleDir = "schema/tree/example";
const manifest = JSON.parse(readFileSync(join(invalidDir, "manifest.json"), "utf8"));

function installFaults(doc: TreeDocument): string[] {
  const faults: string[] = [];
  const host = new FakeHost();
  const container = host.create("div");
  const engine = new Engine({
    host,
    container,
    kinds: basicKinds,
    onFault: (e) => faults.push((e.name ?? "") + ":" + e.message),
  });
  engine.install(doc);
  return faults;
}

describe("schema 样本", () => {
  it("invalid 目录里每个文件都在 manifest 里", () => {
    const files = readdirSync(invalidDir)
      .filter((file) => file.endsWith(".json") && file !== "manifest.json")
      .sort();
    expect(files).toEqual(manifest.map((item: { file: string }) => item.file).sort());
  });

  for (const item of manifest as Array<{
    file: string;
    type: "document" | "node";
    scope: "schema" | "engine";
    fault?: string;
    match?: string;
  }>) {
    it("反例按 manifest 失败：" + item.file, () => {
      const doc = JSON.parse(readFileSync(join(invalidDir, item.file), "utf8"));
      if (item.scope === "schema") {
        expect(validate(doc), JSON.stringify(validate.errors ?? [])).toBe(false);
        return;
      }
      expect(validate(doc), JSON.stringify(validate.errors ?? [])).toBe(true);
      const faults = installFaults(doc as TreeDocument);
      const joined = faults.join("|");
      expect(joined).toContain(item.fault);
      expect(joined).toContain(item.match);
    });
  }

  for (const file of readdirSync(exampleDir)) {
    it("正例合法且能装载：" + file, () => {
      const doc = JSON.parse(readFileSync(join(exampleDir, file), "utf8"));
      expect(validate(doc), JSON.stringify(validate.errors ?? [])).toBe(true);
      if (!doc.root) return;
      expect(installFaults(doc as TreeDocument)).toEqual([]);
    });
  }
});
