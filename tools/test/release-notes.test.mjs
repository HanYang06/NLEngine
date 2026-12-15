import { describe, expect, it } from "vitest";
import {
  compareVersions,
  parseConventionalTitle,
  pickPreviousTag,
  renderReleaseNotes,
  validateReleaseNotes,
} from "../release-notes.mjs";

const REPO = "https://github.com/acme/nl";
const sha = (n) => String(n).padStart(40, "0");
const pr = (n, overrides = {}) => ({
  number: n,
  title: "feat: 新功能 " + n,
  url: REPO + "/pull/" + n,
  author: "alice",
  body: "",
  ...overrides,
});
const commit = (n, subject, pull = null) => ({
  sha: sha(n),
  shortSha: sha(n).slice(0, 7),
  subject,
  body: "",
  authorName: "alice",
  pr: pull,
});

function render(commits, { allowUnlinked = false, allowedUnlinked = [], previousTag = "v0.1.0-alpha" } = {}) {
  return renderReleaseNotes({
    tag: "v0.1.0-alpha.2",
    previousTag,
    date: "2026-12-15",
    repoUrl: REPO,
    commits,
    allowUnlinked,
    allowedUnlinked,
  });
}

describe("发布说明生成", () => {
  it("解析 conventional 标题", () => {
    expect(parseConventionalTitle("feat(scaffold): 交互式提问 + --name")).toEqual({
      type: "feat",
      scope: "scaffold",
      summary: "交互式提问 + --name",
      breaking: false,
    });
    expect(parseConventionalTitle("fix(engine)!: 破坏性改动").breaking).toBe(true);
    expect(parseConventionalTitle("普通标题").type).toBe("other");
    expect(parseConventionalTitle("feat(scaffold): 交互式提问（P7-02、P8-01）").summary).toBe("交互式提问");
  });

  it("按 semver 选上一个 tag", () => {
    expect(compareVersions("v0.1.0-alpha", "v0.1.0-alpha.2")).toBeLessThan(0);
    expect(compareVersions("v0.1.0-alpha.2", "v0.1.0")).toBeLessThan(0);
    expect(compareVersions("v0.1.0", "v0.2.0")).toBeLessThan(0);
    expect(pickPreviousTag(["v0.1.0-alpha", "v0.1.0-alpha.2", "v0.1.0"], "v0.1.0-alpha.2")).toBe(
      "v0.1.0-alpha",
    );
    expect(pickPreviousTag(["v0.1.0-alpha", "v0.1.0-alpha.2"], "v0.1.0-alpha.2")).toBe("v0.1.0-alpha");
    expect(pickPreviousTag(["v0.1.0-alpha"], "v0.1.0-alpha")).toBeNull();
  });

  it("每个 PR 一条，含链接与作者；带完整章节", () => {
    const result = render([
      commit(1, "合并分支", pr(12, { title: "feat(scaffold): 交互式提问", author: "bob" })),
      commit(2, "同一个 PR 的另一个提交", pr(12, { title: "feat(scaffold): 交互式提问", author: "bob" })),
      commit(3, "修复焦点", pr(13, { title: "fix(engine): 修复焦点" })),
    ]);
    expect(result.errors).toEqual([]);
    expect(result.markdown).toContain("[#12](" + REPO + "/pull/12)，@bob");
    expect(result.markdown).toContain("[#13](" + REPO + "/pull/13)，@alice");
    expect(result.markdown.match(/\[#12\]|\(\[#12\]\)/g)).toBeTruthy();
    expect(result.markdown.split(REPO + "/pull/12").length - 1).toBe(1);
    expect(result.markdown).toContain("### 新功能\n\n- scaffold：交互式提问");
    expect(result.markdown).toContain("### 修复\n\n- engine：修复焦点");
    for (const heading of ["安装", "变更", "升级须知", "验证", "已知问题", "贡献者", "完整变更"]) {
      expect(result.markdown).toContain("## " + heading);
    }
    expect(result.markdown).toContain(
      "[" + "v0.1.0-alpha...v0.1.0-alpha.2" + "](" + REPO + "/compare/v0.1.0-alpha...v0.1.0-alpha.2)",
    );
  });

  it("没有 PR 的提交：正式版本报错，历史回填时以 commit 链接列出", () => {
    const commits = [commit(7, "docs: 补文档")];
    const strict = render(commits);
    expect(strict.errors.join("\n")).toContain("没有关联到已合并的 PR");
    const historical = render(commits, { allowUnlinked: true });
    expect(historical.errors).toEqual([]);
    expect(historical.markdown).toContain("[0000000](" + REPO + "/commit/" + sha(7) + ")，alice");
    expect(historical.markdown).toContain("早期版本当时没有强制 PR");
  });

  it("已审核的历史提交按 SHA 放行，仍以 commit 链接列出", () => {
    const history = commit(8, "docs: 历史发布记录");
    const other = commit(9, "docs: 未审核的提交");
    const mixed = render([history, other], { allowedUnlinked: [sha(8)] });
    expect(mixed.errors.join("\n")).toContain("未审核的提交");
    expect(mixed.errors.join("\n")).not.toContain("历史发布记录");
    expect(mixed.markdown).toContain("[0000000](" + REPO + "/commit/" + sha(8) + ")，alice");
    expect(mixed.markdown).toContain("已审核 SHA 豁免");
    expect(render([history], { allowedUnlinked: [sha(8)] }).errors).toEqual([]);
  });

  it("破坏性变更在升级须知里单列", () => {
    const result = render([commit(1, "x", pr(20, { title: "feat!: 移除旧字段" }))]);
    expect(result.markdown).toContain("## 升级须知\n\n- 移除旧字段（[#20](" + REPO + "/pull/20)，@alice）");
    expect(result.markdown).toContain("### 新功能\n\n- 移除旧字段");
  });

  it("首次发布用完整提交链接，没有 compare", () => {
    const result = render([commit(1, "x", pr(1))], { previousTag: null });
    expect(result.markdown).toContain("[" + "v0.1.0-alpha.2" + "](" + REPO + "/commits/v0.1.0-alpha.2)");
    expect(result.markdown).not.toContain("/compare/");
  });
});

describe("发布说明校验", () => {
  it("覆盖所有 PR、章节和 compare 链接时通过", () => {
    const commits = [commit(1, "合并分支", pr(12)), commit(2, "修复", pr(13))];
    const rendered = render(commits);
    const errors = validateReleaseNotes({
      markdown: rendered.markdown,
      tag: "v0.1.0-alpha.2",
      previousTag: "v0.1.0-alpha",
      repoUrl: REPO,
      prs: [pr(12), pr(13)],
      unlinkedCommits: [],
    });
    expect(errors).toEqual([]);
  });

  it("缺 PR、缺章节、有占位符都会失败", () => {
    const commits = [commit(1, "合并分支", pr(12)), commit(2, "修复", pr(13))];
    let markdown = render(commits).markdown;
    markdown = markdown.replace(/\[#13\]\([^)]+\)/, "");
    markdown = markdown.replace("## 已知问题", "## 待补");
    markdown += "\nTODO\n";
    const errors = validateReleaseNotes({
      markdown,
      tag: "v0.1.0-alpha.2",
      previousTag: "v0.1.0-alpha",
      repoUrl: REPO,
      prs: [pr(12), pr(13)],
      unlinkedCommits: [],
    }).join("\n");
    expect(errors).toContain("没有覆盖 PR #13");
    expect(errors).toContain("缺少章节：## 已知问题");
    expect(errors).toContain("占位符");
  });

  it("未关联 PR 的提交在严格模式下失败，历史模式要求被覆盖", () => {
    const unlinked = commit(9, "docs: 手工发布记录");
    const committed = render([unlinked], { allowUnlinked: true });
    const base = {
      markdown: committed.markdown,
      tag: "v0.1.0-alpha.2",
      previousTag: "v0.1.0-alpha",
      repoUrl: REPO,
      prs: [],
      unlinkedCommits: [unlinked],
    };
    expect(validateReleaseNotes({ ...base })).toEqual(
      expect.arrayContaining([expect.stringContaining("没有关联 PR")]),
    );
    expect(validateReleaseNotes({ ...base, allowUnlinked: true })).toEqual([]);
    const missing = committed.markdown.split(REPO + "/commit/" + sha(9)).join("https://example.invalid/none");
    expect(validateReleaseNotes({ ...base, allowUnlinked: true, markdown: missing })).toEqual(
      expect.arrayContaining([expect.stringContaining("没有覆盖未关联 PR 的提交")]),
    );
  });

  it("按 SHA 的历史豁免只放行清单内提交，且仍要求覆盖 commit 链接", () => {
    const allowedCommit = commit(8, "docs: 历史发布记录");
    const other = commit(9, "docs: 未审核的提交");
    const committed = render([allowedCommit, other], { allowedUnlinked: [sha(8)] });
    const base = {
      markdown: committed.markdown,
      tag: "v0.1.0-alpha.2",
      previousTag: "v0.1.0-alpha",
      repoUrl: REPO,
      prs: [],
      unlinkedCommits: [allowedCommit, other],
      allowedUnlinked: [sha(8)],
    };
    const errors = validateReleaseNotes(base).join("\n");
    expect(errors).toContain("有 1 个提交没有关联 PR");
    expect(errors).not.toContain("历史发布记录");
    expect(validateReleaseNotes({ ...base, unlinkedCommits: [allowedCommit] })).toEqual([]);
    const missing = committed.markdown.split(REPO + "/commit/" + sha(8)).join("https://example.invalid/none");
    expect(validateReleaseNotes({ ...base, markdown: missing, unlinkedCommits: [allowedCommit] })).toEqual(
      expect.arrayContaining([expect.stringContaining("没有覆盖未关联 PR 的提交")]),
    );
  });
});
