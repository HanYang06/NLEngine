import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkThemes } from "../check-themes.mjs";

let root;

function write(rel, text) {
  const file = join(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "nl-themes-"));
  write("packages/theme/styles/tokens.json", JSON.stringify({ tokens: { "--a": {}, "--b": {} } }));
  write("packages/theme/styles/themes/dark.css", ":root { --a: #000; --b: #fff; }\n");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("主题门禁", () => {
  it("合法夹具通过", () => {
    expect(checkThemes(root).errors).toEqual([]);
  });

  it("缺 token 会报错", () => {
    write("packages/theme/styles/themes/dark.css", ":root { --a: #000; }\n");
    expect(checkThemes(root).errors.join("\n")).toContain("缺少 token");
  });

  it("多 token 会报错", () => {
    write("packages/theme/styles/tokens.json", JSON.stringify({ tokens: { "--a": {} } }));
    expect(checkThemes(root).errors.join("\n")).toContain("多出 token");
  });

  it("重复定义会报错", () => {
    write("packages/theme/styles/themes/dark.css", ":root { --a: #000; --a: #111; --b: #fff; }\n");
    expect(checkThemes(root).errors.join("\n")).toContain("重复定义");
  });

  it("空 token 会报错", () => {
    write("packages/theme/styles/tokens.json", JSON.stringify({ tokens: {} }));
    expect(checkThemes(root).errors.join("\n")).toContain("没有 token");
  });

  it("没有主题文件会报错", () => {
    rmSync(join(root, "packages/theme/styles/themes"), { recursive: true, force: true });
    expect(checkThemes(root).errors.join("\n")).toContain("没有主题目录");
  });
});
