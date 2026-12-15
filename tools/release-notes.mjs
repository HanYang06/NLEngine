#!/usr/bin/env node
/**
 * 发布说明的生成与校验。
 *
 * 规则：
 * - 发布说明以上一个 tag 到当前 tag 之间合并的 PR 为条目来源；每条带 PR 链接与作者。
 * - 没有关联 PR 的提交在正式版本里会让生成/校验失败；历史版本可用 --allow-unlinked，
 *   这时提交会以 commit 链接列出，不会被悄悄丢掉。
 * - PR 关联校验启用前已经直接进入 main 的提交，只有按发布版本明确列在
 *   LEGACY_UNLINKED_BY_TAG 里的完整 SHA 才可放行；它们仍以 commit 链接列出。
 * - docs/history/releases/<tag>.md 是发布说明文件：先由本脚本生成草稿，再人工补亮点 /
 *   升级须知 / 已知问题；自动列出的 PR 与提交不能删。
 *
 * 用法（生成）：
 *   node tools/release-notes.mjs vX.Y.Z [--previous vPrev] [--write] [--allow-unlinked]
 * 用法（校验）：
 *   node tools/check-release-notes.mjs vX.Y.Z [--allow-unlinked]
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export const SECTION_ORDER = ["feat", "fix", "perf", "docs", "engineering", "other"];
export const SECTION_TITLES = {
  feat: "新功能",
  fix: "修复",
  perf: "性能",
  docs: "文档",
  engineering: "工程、测试与依赖",
  other: "其他变更",
};

const ENGINEERING_TYPES = new Set(["refactor", "test", "build", "ci", "chore", "style", "revert"]);
const REQUIRED_SECTIONS = ["安装", "变更", "升级须知", "验证", "已知问题", "贡献者", "完整变更"];

/**
 * PR 关联校验启用前已经直接进入 main 的提交。
 * 只按发布版本放行完整 SHA，且仍以 commit 链接列在发布说明里；新提交不要加到这里。
 */
export const LEGACY_UNLINKED_BY_TAG = {
  "v0.1.0-alpha.3": [
    "2d92d3c75d5d179405537652a16f11d20b7e33f2",
    "d8c2f02f96f17f17fa770bc6499912d5bdcdf83c",
    "c678e158e9644cc3b58d44edd3ff493962f96cf2",
    "2a3c2c617547acbab5a3cf52a40519b91609f4bb",
    "7eea4b6d4fd63a5d32e5883a7088adfc4a592352",
    "ff614db46e48e9f5470fd6383fef078a19ae64f4",
  ],
};

export function legacyUnlinkedForTag(tag) {
  return LEGACY_UNLINKED_BY_TAG[tag] ?? [];
}

export function parseConventionalTitle(title, body = "") {
  const raw = String(title ?? "").trim();
  const match = /^([a-zA-Z]+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/.exec(raw);
  const breakingByBody = /(^|\n)BREAKING[ -]CHANGE:/i.test(String(body ?? ""));
  if (!match) return { type: "other", scope: "", summary: raw, breaking: breakingByBody };
  return {
    type: match[1].toLowerCase(),
    scope: match[2] ?? "",
    summary: match[4].replace(/\s*[（(](?:P\d+-\d+(?:[、,，]\s*)?)+[）)]\s*$/, "").trim(),
    breaking: Boolean(match[3]) || breakingByBody,
  };
}

export function sectionForType(type) {
  if (type === "feat" || type === "fix" || type === "perf" || type === "docs") return type;
  if (ENGINEERING_TYPES.has(type)) return "engineering";
  return "other";
}

export function parseVersion(tag) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(tag).trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

function compareIdentifiers(a, b) {
  const an = /^\d+$/.test(a);
  const bn = /^\d+$/.test(b);
  if (an && bn) return Math.sign(Number(a) - Number(b));
  if (an) return -1;
  if (bn) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
}

export function compareVersions(a, b) {
  const va = parseVersion(a);
  const vb = parseVersion(b);
  if (!va || !vb) throw new Error("不是可比较的版本 tag：" + a + " / " + b);
  for (const key of ["major", "minor", "patch"]) {
    if (va[key] !== vb[key]) return Math.sign(va[key] - vb[key]);
  }
  if (va.prerelease.length === 0 && vb.prerelease.length === 0) return 0;
  if (va.prerelease.length === 0) return 1;
  if (vb.prerelease.length === 0) return -1;
  for (let i = 0; i < Math.max(va.prerelease.length, vb.prerelease.length); i++) {
    if (va.prerelease[i] === undefined) return -1;
    if (vb.prerelease[i] === undefined) return 1;
    const cmp = compareIdentifiers(va.prerelease[i], vb.prerelease[i]);
    if (cmp !== 0) return cmp;
  }
  return 0;
}

export function pickPreviousTag(tags, tag) {
  if (!parseVersion(tag)) return null;
  let best = null;
  for (const candidate of tags) {
    if (candidate === tag || !parseVersion(candidate)) continue;
    if (compareVersions(candidate, tag) >= 0) continue;
    if (best === null || compareVersions(candidate, best) > 0) best = candidate;
  }
  return best;
}

function itemLine(entry) {
  const prefix = entry.parsed.scope ? entry.parsed.scope + "：" : "";
  return (
    "- " +
    prefix +
    entry.parsed.summary +
    "（[" +
    entry.label +
    "](" +
    entry.url +
    ")，" +
    entry.author +
    "）"
  );
}

export function renderReleaseNotes({
  tag,
  previousTag,
  date,
  repoUrl,
  commits,
  allowUnlinked = false,
  allowedUnlinked = [],
}) {
  const errors = [];
  const sections = new Map(SECTION_ORDER.map((key) => [key, []]));
  const breaking = [];
  const contributors = new Map();
  const seenPrs = new Set();
  const unlinkedCommits = [];
  const allowedShas = new Set(allowedUnlinked);
  const addContributor = (author, isPr) => {
    if (!author) return;
    const key = String(author).replace(/^@/, "").toLowerCase();
    if (contributors.has(key)) return;
    contributors.set(key, isPr ? "@" + author.replace(/^@/, "") : String(author));
  };

  for (const commit of commits) {
    if (commit.pr) {
      if (seenPrs.has(commit.pr.number)) continue;
      seenPrs.add(commit.pr.number);
      const parsed = parseConventionalTitle(commit.pr.title, commit.pr.body);
      const entry = {
        parsed,
        url: commit.pr.url,
        label: "#" + commit.pr.number,
        author: commit.pr.author ? "@" + commit.pr.author : commit.pr.authorName || "未知作者",
      };
      const line = itemLine(entry);
      sections.get(sectionForType(parsed.type)).push(line);
      if (parsed.breaking) breaking.push(line);
      addContributor(commit.pr.author, true);
    } else {
      unlinkedCommits.push(commit);
      const parsed = parseConventionalTitle(commit.subject, commit.body);
      const entry = {
        parsed,
        url: repoUrl + "/commit/" + commit.sha,
        label: commit.shortSha || String(commit.sha).slice(0, 7),
        author: commit.authorName || "未知作者",
      };
      const line = itemLine(entry);
      sections.get(sectionForType(parsed.type)).push(line);
      if (parsed.breaking) breaking.push(line);
      addContributor(commit.authorName, false);
    }
  }

  const blockingUnlinked = unlinkedCommits.filter((commit) => !allowedShas.has(commit.sha));
  if (!allowUnlinked && blockingUnlinked.length > 0) {
    errors.push(
      "有 " +
        blockingUnlinked.length +
        " 个提交没有关联到已合并的 PR：" +
        blockingUnlinked.map((c) => c.shortSha + " " + c.subject).join("；"),
    );
  }

  const version = tag.replace(/^v/, "");
  const compareUrl = previousTag
    ? repoUrl + "/compare/" + previousTag + "..." + tag
    : repoUrl + "/commits/" + tag;
  const lines = [
    "# " + tag,
    "",
    "发布日期：" + date,
    "",
    "## 安装",
    "",
    "```bash",
    "npm i @hanyang06/engine@" + version + " @hanyang06/sdk@" + version + " @hanyang06/protocol@" + version,
    "npm create nlframework@" + version + " my-app -- --template ts",
    "```",
    "",
    "## 变更",
    "",
  ];
  if (allowUnlinked && unlinkedCommits.length > 0) {
    lines.push("> 早期版本当时没有强制 PR，未关联 PR 的提交以提交链接列出。", "");
  } else if (unlinkedCommits.some((commit) => allowedShas.has(commit.sha))) {
    lines.push(
      "> 下面带提交链接的条目是 PR 关联校验启用前已进入 main 的历史提交；本次按已审核 SHA 豁免，新提交仍需关联已合并 PR。",
      "",
    );
  }
  for (const key of SECTION_ORDER) {
    const items = sections.get(key);
    if (items.length === 0) continue;
    lines.push("### " + SECTION_TITLES[key], "", ...items, "");
  }
  if (lines[lines.length - 1] !== "") lines.push("");
  lines.push(
    "## 升级须知",
    "",
    ...(breaking.length > 0 ? breaking : ["- 未发现标记为破坏性的变更。"]),
    "",
    "## 验证",
    "",
    "- 发布前检查由 [Release workflow](" +
      repoUrl +
      "/actions/workflows/release.yml) 执行：`npm run check`、`npm run verify:pack`、`npm run verify:scaffold`。",
    "",
    "## 已知问题",
    "",
    "- 完整的能力缺口见 [status.md](" + repoUrl + "/blob/main/docs/status.md)。",
    "",
    "## 贡献者",
    "",
    contributors.size > 0 ? [...contributors.values()].join("、") : "—",
    "",
    "## 完整变更",
    "",
    "[" + (previousTag ? previousTag + "..." + tag : tag) + "](" + compareUrl + ")",
    "",
  );
  return { markdown: lines.join("\n"), errors, unlinkedCommits };
}

export function validateReleaseNotes({
  markdown,
  tag,
  previousTag,
  repoUrl,
  prs = [],
  unlinkedCommits = [],
  allowUnlinked = false,
  allowedUnlinked = [],
}) {
  const errors = [];
  const allowedShas = new Set(allowedUnlinked);
  if (String(markdown).split(/\r?\n/)[0].trim() !== "# " + tag) {
    errors.push("第一行应为一级标题 # " + tag);
  }
  if (!/发布日期：\d{4}-\d{2}-\d{2}/.test(markdown)) errors.push("缺少发布日期：YYYY-MM-DD");
  for (const heading of REQUIRED_SECTIONS) {
    if (!new RegExp("^## " + heading + "$", "m").test(markdown)) errors.push("缺少章节：## " + heading);
  }
  if (/\bTODO\b|待补|待填|<!--/.test(markdown)) errors.push("发布说明里还有占位符 / TODO");
  for (const pr of prs) {
    if (!markdown.includes(pr.url)) errors.push("没有覆盖 PR #" + pr.number + "：" + pr.url);
  }
  if (previousTag) {
    if (!markdown.includes("/compare/" + previousTag + "..." + tag)) {
      errors.push("缺少与上一个版本的 compare 链接：" + previousTag + "..." + tag);
    }
  } else if (!markdown.includes(repoUrl + "/commits/" + tag)) {
    errors.push("首次发布缺少完整提交链接：" + repoUrl + "/commits/" + tag);
  }
  for (const commit of unlinkedCommits) {
    const url = repoUrl + "/commit/" + commit.sha;
    if (!markdown.includes(url)) errors.push("没有覆盖未关联 PR 的提交 " + commit.shortSha + "：" + url);
  }
  const blockingUnlinked = unlinkedCommits.filter((commit) => !allowedShas.has(commit.sha));
  if (!allowUnlinked && blockingUnlinked.length > 0) {
    errors.push(
      "有 " +
        blockingUnlinked.length +
        " 个提交没有关联 PR；请先开 PR 合入，或仅在回填历史版本时使用 --allow-unlinked",
    );
  }
  return errors;
}

function git(root, args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

export function readCommits(root, tag, previousTag) {
  const format = "%H%x1f%h%x1f%s%x1f%an%x1f%b%x1e";
  const range = previousTag ? previousTag + ".." + tag : tag;
  const raw = execFileSync("git", ["log", "--format=" + format, range], {
    cwd: root,
    encoding: "utf8",
  });
  return raw
    .split("\x1e")
    .map((record) => record.trim())
    .filter(Boolean)
    .map((record) => {
      const [sha, shortSha, subject, authorName, ...rest] = record.split("\x1f");
      return { sha, shortSha, subject, authorName, body: rest.join("\x1f") };
    });
}

function splitRepoSlug(text) {
  const cleaned = String(text)
    .trim()
    .replace(/^git@github\.com:/, "https://github.com/")
    .replace(/^ssh:\/\/git@github\.com\//, "https://github.com/");
  const match = /^https?:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(cleaned);
  if (!match) return null;
  return match[1] + "/" + match[2].replace(/\.git$/, "");
}

export function getRepoSlug(root) {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  const url = git(root, ["remote", "get-url", "origin"]);
  const slug = splitRepoSlug(url);
  if (!slug) throw new Error("无法从 origin 解析 GitHub 仓库：" + url);
  return slug;
}

export function getGithubToken() {
  const env = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  if (env) return env.trim();
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8" }).trim();
  } catch {
    throw new Error("缺少 GitHub token：设置 GH_TOKEN，或先运行 gh auth login");
  }
}

async function fetchPrForCommit(slug, sha, token, fetchImpl) {
  const response = await fetchImpl("https://api.github.com/repos/" + slug + "/commits/" + sha + "/pulls", {
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "User-Agent": "nlframework-release-notes",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(
      "GitHub API " + response.status + "：查询 " + sha + " 的关联 PR 失败：" + text.slice(0, 300),
    );
  }
  const pulls = await response.json();
  const hit =
    pulls.find((pr) => pr.merged_at && pr.base?.ref === "main") ?? pulls.find((pr) => pr.merged_at) ?? null;
  if (!hit) return null;
  return {
    number: hit.number,
    title: hit.title,
    url: hit.html_url,
    author: hit.user?.login ?? "",
    body: hit.body ?? "",
    labels: (hit.labels ?? []).map((label) => label.name),
  };
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      results[index] = await fn(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

export async function collectReleaseData({
  root = process.cwd(),
  tag,
  previousTag,
  date,
  token,
  repoSlug,
  fetchImpl = fetch,
}) {
  const tags = git(root, ["tag", "--merged", tag]).split(/\r?\n/).filter(Boolean);
  const prev = previousTag === undefined ? pickPreviousTag(tags, tag) : previousTag;
  const resolvedDate =
    date ?? execFileSync("git", ["log", "-1", "--format=%as", tag], { cwd: root, encoding: "utf8" }).trim();
  const repo = repoSlug ?? getRepoSlug(root);
  const repoUrl = "https://github.com/" + repo;
  const commits = readCommits(root, tag, prev);
  const tokenValue = token ?? getGithubToken();
  const pulls = await mapLimit(commits, 8, (commit) =>
    fetchPrForCommit(repo, commit.sha, tokenValue, fetchImpl),
  );
  commits.forEach((commit, index) => {
    commit.pr = pulls[index];
  });
  const prNumbers = new Set();
  const prs = [];
  for (const commit of commits) {
    if (!commit.pr || prNumbers.has(commit.pr.number)) continue;
    prNumbers.add(commit.pr.number);
    prs.push(commit.pr);
  }
  const unlinkedCommits = commits.filter((commit) => !commit.pr);
  return {
    tag,
    previousTag: prev,
    date: resolvedDate,
    repoSlug: repo,
    repoUrl,
    commits,
    prs,
    unlinkedCommits,
  };
}

function parseCli(argv) {
  const args = { tag: "", previousTag: undefined, date: undefined, write: false, allowUnlinked: false };
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];
    if (arg === "--write") args.write = true;
    else if (arg === "--allow-unlinked") args.allowUnlinked = true;
    else if (arg === "--previous") args.previousTag = argv[++index];
    else if (arg === "--date") args.date = argv[++index];
    else if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg.startsWith("--")) throw new Error("未知选项：" + arg);
    else if (!args.tag) args.tag = arg;
    else throw new Error("多余的参数：" + arg);
  }
  return args;
}

async function main() {
  let args;
  try {
    args = parseCli(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  if (args.help) {
    console.log(
      "用法：node tools/release-notes.mjs v<version> [--previous vPrev] [--write] [--allow-unlinked] [--date YYYY-MM-DD]",
    );
    return;
  }
  if (!/^v\d/.test(args.tag)) {
    console.error(
      "用法：node tools/release-notes.mjs v<version> [--previous vPrev] [--write] [--allow-unlinked] [--date YYYY-MM-DD]",
    );
    process.exit(2);
  }
  const root = process.cwd();
  const data = await collectReleaseData({
    root,
    tag: args.tag,
    previousTag: args.previousTag,
    date: args.date,
  });
  const rendered = renderReleaseNotes({
    tag: data.tag,
    previousTag: data.previousTag,
    date: data.date,
    repoUrl: data.repoUrl,
    commits: data.commits,
    allowUnlinked: args.allowUnlinked,
    allowedUnlinked: legacyUnlinkedForTag(data.tag),
  });
  if (rendered.errors.length > 0) {
    console.error("生成发布说明 FAIL：");
    for (const error of rendered.errors) console.error("  - " + error);
    process.exit(1);
  }
  const output = join(root, "docs", "history", "releases", data.tag + ".md");
  if (args.write) {
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, rendered.markdown);
    console.log("已写入发布说明：" + output);
  } else {
    process.stdout.write(rendered.markdown);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
