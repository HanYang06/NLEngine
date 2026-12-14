#!/usr/bin/env node
/**
 * 为 tag 创建 GitHub Release。发布 workflow 在 npm publish 成功后调用；也可以本地补建。
 * 说明文件放在 docs/history/releases/<tag>.md；找不到时用 GitHub 自动生成的 release notes。
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const tag = process.argv[2] ?? process.env.RELEASE_TAG ?? "";
if (!/^v\d/.test(tag)) {
  console.error("用法：node tools/create-github-release.mjs v<version>");
  process.exit(2);
}

function gh(args) {
  const result = spawnSync("gh", args, { cwd: ROOT, encoding: "utf8" });
  if (result.error) throw new Error("调用 gh 失败：" + result.error.message);
  return result;
}

const existing = gh(["release", "view", tag, "--json", "tagName"]);
if (existing.status === 0) {
  console.log("GitHub Release 已存在，跳过：" + tag);
  process.exit(0);
}

const notes = join(ROOT, "docs", "history", "releases", tag + ".md");
const args = ["release", "create", tag, "--title", tag, "--verify-tag"];
if (/-/.test(tag)) args.push("--prerelease");
if (existsSync(notes)) args.push("--notes-file", notes);
else args.push("--generate-notes");
const created = gh(args);
if (created.status !== 0) {
  console.error((created.stderr || created.stdout || "").trim());
  process.exit(1);
}
console.log(
  "已创建 GitHub Release：" +
    tag +
    (existsSync(notes) ? "（docs/history/releases/" + tag + ".md）" : "（自动生成说明）"),
);
