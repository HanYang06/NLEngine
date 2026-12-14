import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkPackages } from "../check-packages.mjs";

let root;

function write(rel, text) {
  const file = join(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function pkg(patch = {}) {
  return {
    name: "@nlframework/a",
    version: "0.1.0-alpha",
    license: "MIT",
    type: "module",
    main: "dist/index.js",
    types: "dist/index.d.ts",
    exports: { ".": { types: "./dist/index.d.ts", default: "./dist/index.js" } },
    files: ["dist", "README.md", "LICENSE"],
    repository: { type: "git", url: "https://example.invalid/nl.git", directory: "packages/a" },
    ...patch,
  };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "nl-packages-"));
  write("tsconfig.json", JSON.stringify({ files: [], references: [{ path: "./packages/a" }] }));
  write("packages/a/tsconfig.json", "{}");
  write("packages/a/src/index.ts", "export {};\n");
  write("packages/a/dist/index.js", "export {};\n");
  write("packages/a/dist/index.d.ts", "export {};\n");
  write("packages/a/README.md", "# a\n");
  write("packages/a/LICENSE", "MIT\n");
  write("packages/a/package.json", JSON.stringify(pkg(), null, 2));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("包清单门禁", () => {
  it("合法夹具通过", () => {
    expect(checkPackages(root).errors).toEqual([]);
  });

  it("发布包仍是 private 会报错", () => {
    write("packages/a/package.json", JSON.stringify(pkg({ private: true })));
    expect(checkPackages(root).errors.join("\n")).toContain("仍是 private");
  });

  it("license 不是 MIT 会报错", () => {
    write("packages/a/package.json", JSON.stringify(pkg({ license: "Apache-2.0" })));
    expect(checkPackages(root).errors.join("\n")).toContain("license 必须是 MIT");
  });

  it("files 漏了 dist 会报错", () => {
    write("packages/a/package.json", JSON.stringify(pkg({ files: ["README.md"] })));
    expect(checkPackages(root).errors.join("\n")).toContain("files 必须包含 dist");
  });

  it("内部依赖版本漂移会报错", () => {
    write("packages/a/package.json", JSON.stringify(pkg({ dependencies: { "@nlframework/a": "0.0.1" } })));
    expect(checkPackages(root).errors.join("\n")).toContain("与包版本 0.1.0-alpha 不一致");
  });

  it("包目录缺 LICENSE 会报错", () => {
    rmSync(join(root, "packages/a/LICENSE"));
    expect(checkPackages(root).errors.join("\n")).toContain("缺少 LICENSE");
  });
});
