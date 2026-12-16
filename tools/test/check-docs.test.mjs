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

  it("非 P 编号的受阻待办按 backlog 规则也通过", () => {
    write(
      "docs/backlog.md",
      "# 待办\n\n| 编号 | 问题 | 证据 | 验收 | 状态 |\n| --- | --- | --- | --- | --- |\n| dependabot-auto-merge | 等真实 PR | 状态文档 | 自动合并 | 受阻 |\n",
    );
    expect(checkDocs(root).errors).toEqual([]);
  });

  it("带明确说明的空队列通过文档检查", () => {
    write("docs/backlog.md", "# 待办\n\n## 当前未完成\n\n> 当前没有未完成的待办。\n");
    expect(checkDocs(root).errors).toEqual([]);
  });

  it("空 backlog 没有明确说明仍会报错", () => {
    write(
      "docs/backlog.md",
      "# 待办\n\n| 编号 | 问题 | 证据 | 验收 | 状态 |\n| --- | --- | --- | --- | --- |\n",
    );
    expect(checkDocs(root).errors.join("\n")).toContain("没解析到任何待办行");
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

  it("status 任意位置的失效 backlog 编号都会报错", () => {
    write(
      "docs/status.md",
      "# 状态\n\n| 能力 | 状态 | 证据 | 缺口 |\n| --- | --- | --- | --- |\n| x | ✅ | — | 见 P9-99 |\n",
    );
    expect(checkDocs(root).errors.join("\n")).toContain("引用了不存在的待办：P9-99");
  });

  it("文档必须放在允许的栏目", () => {
    write("docs/loose.md", "# 松\n");
    write(
      "docs/README.md",
      "# 文档\n\n- [backlog](backlog.md)\n- [status](status.md)\n- [loose](loose.md)\n",
    );
    expect(checkDocs(root).errors.join("\n")).toContain("文档不在约定的栏目里");
  });

  it("reference 文档必须有其他文档的入链", () => {
    write("docs/reference/orphan.md", "# 孤儿\n");
    write(
      "docs/README.md",
      "# 文档\n\n- [backlog](backlog.md)\n- [status](status.md)\n- [orphan](reference/orphan.md)\n",
    );
    expect(checkDocs(root).errors.join("\n")).toContain("没有来自其他文档的入链");
  });

  it("互相引用的栏目文档通过检查", () => {
    write("docs/reference/a.md", "# A\n\n见 [b](b.md)。\n");
    write("docs/reference/b.md", "# B\n\n见 [a](a.md)。\n");
    write(
      "docs/README.md",
      "# 文档\n\n- [backlog](backlog.md)\n- [status](status.md)\n- [a](reference/a.md)\n- [b](reference/b.md)\n",
    );
    expect(checkDocs(root).errors).toEqual([]);
  });

  it("锚点链接必须对应目标标题", () => {
    write("docs/reference/a.md", "# A\n\n## Hello World\n\n见 [b](b.md)。\n");
    write("docs/reference/b.md", "# B\n\n[好](a.md#hello-world) [坏](a.md#nope)\n");
    write(
      "docs/README.md",
      "# 文档\n\n- [backlog](backlog.md)\n- [status](status.md)\n- [a](reference/a.md)\n- [b](reference/b.md)\n",
    );
    expect(checkDocs(root).errors.join("\n")).toContain("链接锚点不存在：a.md#nope");
  });

  it("禁止一句话式小节", () => {
    write("docs/reference/slogan.md", "# 标题\n\n## 一句话\n\n内容\n");
    write(
      "docs/README.md",
      "# 文档\n\n- [backlog](backlog.md)\n- [status](status.md)\n- [slogan](reference/slogan.md)\n",
    );
    expect(checkDocs(root).errors.join("\n")).toContain("不要写“一句话”式小节");
  });

  it("skills 目录允许放对外 Skill", () => {
    write("docs/skills/nlframework/SKILL.md", "# Skill\n");
    write(
      "docs/README.md",
      "# 文档\n\n- [backlog](backlog.md)\n- [status](status.md)\n- [skill](skills/nlframework/SKILL.md)\n",
    );
    expect(checkDocs(root).errors).toEqual([]);
  });
});
