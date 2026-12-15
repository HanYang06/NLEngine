#!/usr/bin/env node
/**
 * 发布前校验 docs/history/releases/<tag>.md：
 * - 覆盖上一个 tag 到当前 tag 之间合并的每个 PR；
 * - 覆盖每个未关联 PR 的提交（正式版本不允许有未关联 PR 的提交）；
 * - 固定章节、日期与 compare 链接齐全，没有占位符。
 *
 * 回填历史版本时可临时传 --allow-unlinked（Release workflow 不传）。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { collectReleaseData, legacyUnlinkedForTag, validateReleaseNotes } from "./release-notes.mjs";

const args = process.argv.slice(2);
const allowUnlinked = args.includes("--allow-unlinked");
const tag = args.find((arg) => !arg.startsWith("--")) ?? process.env.RELEASE_TAG ?? "";
if (!/^v\d/.test(tag)) {
  console.error("用法：node tools/check-release-notes.mjs v<version> [--allow-unlinked]");
  process.exit(2);
}

const root = process.cwd();
const data = await collectReleaseData({ root, tag });
const file = join(root, "docs", "history", "releases", tag + ".md");
const allowedUnlinked = legacyUnlinkedForTag(tag);
let markdown;
try {
  markdown = readFileSync(file, "utf8");
} catch {
  console.error("发布说明检查 FAIL：缺少 " + file);
  process.exit(1);
}
const errors = validateReleaseNotes({
  markdown,
  tag: data.tag,
  previousTag: data.previousTag,
  repoUrl: data.repoUrl,
  prs: data.prs,
  unlinkedCommits: data.unlinkedCommits,
  allowUnlinked,
  allowedUnlinked,
});
if (errors.length > 0) {
  console.error("发布说明检查 FAIL：" + tag);
  for (const error of errors) console.error("  - " + error);
  process.exit(1);
}
console.log(
  "发布说明检查 PASS：" +
    tag +
    "（PR " +
    data.prs.length +
    " 个，未关联提交 " +
    data.unlinkedCommits.length +
    " 个，已审核历史豁免 " +
    data.unlinkedCommits.filter((commit) => allowedUnlinked.includes(commit.sha)).length +
    " 个）",
);
