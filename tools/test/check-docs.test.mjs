import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkDocs } from "../check-docs.mjs";

let root;

function write(rel, text) {
  const file = join(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "nl-docs-"));
  write("README.md", "# 项目\n\n\x60\x60\x60bash\nnpm run verify\n\x60\x60\x60\n");
  write("docs/README.md", "# 文档\n\n- [backlog](backlog.md)\n- [status](status.md)\n");
  write(
    "docs/backlog.md",
    "# 待办\n\n| 编号 | 问题 | 证据 | 验收 | 状态 |\n| --- | --- | --- | --- | --- |\n| P1-01 | x | y | 一条命令 | 未做 |\n",
  );
  write("docs/status.md", "# 状态\n");
  write("package.json", JSON.stringify({ scripts: { verify: "node tools/verify.mjs" } }));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("文档门禁", () => {
  it("合法夹具通过", () => {
    expect(checkDocs(root).errors).toEqual([]);
  });

  it("坏链接会报错", () => {
    write("README.md", "[x](missing.md)\n");
    expect(checkDocs(root).errors.join("\n")).toContain("链接指向不存在的文件");
  });

  it("未登记的文档会报错", () => {
    write("docs/extra.md", "# extra\n");
    expect(checkDocs(root).errors.join("\n")).toContain("文档没有登记进索引");
  });

  it("backlog 缺验收会报错", () => {
    write(
      "docs/backlog.md",
      "# 待办\n\n| 编号 | 问题 | 证据 | 验收 | 状态 |\n| --- | --- | --- | --- | --- |\n| P1-01 | x | y | — | 未做 |\n",
    );
    expect(checkDocs(root).errors.join("\n")).toContain("缺少验收标准");
  });

  it("非法状态会报错", () => {
    write(
      "docs/backlog.md",
      "# 待办\n\n| 编号 | 问题 | 证据 | 验收 | 状态 |\n| --- | --- | --- | --- | --- |\n| P1-01 | x | y | 一条命令 | 未知 |\n",
    );
    expect(checkDocs(root).errors.join("\n")).toContain("状态不合法");
  });

  it("写死计数会报错", () => {
    write("README.md", "3 个单测\n");
    expect(checkDocs(root).errors.join("\n")).toContain("不要写死计数");
  });

  it("README 漏了 verify 脚本会报错", () => {
    write("package.json", JSON.stringify({ scripts: { verify: "a", "verify:extra": "b" } }));
    expect(checkDocs(root).errors.join("\n")).toContain("npm run verify:extra");
  });

  it("已完成的条目应移入归档", () => {
    write(
      "docs/backlog.md",
      "# 待办\n\n| 编号 | 问题 | 证据 | 验收 | 状态 |\n| --- | --- | --- | --- | --- |\n| P1-01 | x | y | 一条命令 | 完成 |\n",
    );
    expect(checkDocs(root).errors.join("\n")).toContain("应移到 docs/history/backlog-archive.md");
  });

  it("每篇文档只能有一个 H1", () => {
    write("docs/two.md", "# 一\n\n# 二\n");
    write("docs/README.md", "# 文档\n\n- [backlog](backlog.md)\n- [status](status.md)\n- [two](two.md)\n");
    expect(checkDocs(root).errors.join("\n")).toContain("只能有一个一级标题");
  });

  it("当前文档不能引用 backlog 编号", () => {
    write("docs/reference/example.md", "# 示例\n\n见 P1-01。\n");
    write(
      "docs/README.md",
      "# 文档\n\n- [backlog](backlog.md)\n- [status](status.md)\n- [example](reference/example.md)\n",
    );
    expect(checkDocs(root).errors.join("\n")).toContain("不要引用 backlog 编号");
  });

  it("历史文档可以保留 backlog 编号", () => {
    write("docs/history/old.md", "# 旧事\n\nP1-01 已完成。\n");
    write(
      "docs/README.md",
      "# 文档\n\n- [backlog](backlog.md)\n- [status](status.md)\n- [old](history/old.md)\n",
    );
    expect(checkDocs(root).errors).toEqual([]);
  });
});
