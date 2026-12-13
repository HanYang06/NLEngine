#!/usr/bin/env node
/**
 * 文档防腐检查：只查「能机械判定」的东西。
 *
 * 1. 禁止硬编码计数（数字一定会腐）
 * 2. markdown 相对链接必须指向存在的文件
 * 3. 文档里反引号包住的文件路径必须存在
 * 4. README 不许再维护状态清单（只留链接）
 * 5. 状态表里的 backlog 编号必须真实存在；backlog 每条必须有验收标准
 * 6. 每篇 docs/*.md 都要在 docs/README.md 里登记
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const ROOT = process.cwd();
const errors = [];
const fail = (file, message) => errors.push(file + "：" + message);

const walkDocs = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return walkDocs(full);
    return entry.name.endsWith(".md") ? [full] : [];
  });

const files = [join(ROOT, "README.md"), ...walkDocs(join(ROOT, "docs"))];

/** 去掉围栏代码块，避免把示例里的路径当成真路径 */
function prose(text) {
  const out = [];
  let fenced = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
      out.push("");
      continue;
    }
    out.push(fenced ? "" : line);
  }
  return out.join("\n");
}

const existsFrom = (file, spec) => {
  const cleaned = spec.split("#")[0].split("?")[0];
  if (!cleaned) return true;
  const candidates = [resolve(ROOT, cleaned), resolve(dirname(file), cleaned)];
  return candidates.some((p) => existsSync(p));
};

// ---- 1. 硬编码计数 ----
const COUNTERS = [/\d+\s*个单测/, /\d+\s*项端到端/, /\d+\s*个用例/];

// ---- 2. 链接 ----
const LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

// ---- 3. 反引号里的路径 ----
const CODE = /`([^`\n]+)`/g;
// 只查「带目录的、带已知扩展名的」路径：裸文件名（kinds.json）和目录（packages/x/test）不算。
const PATHLIKE = /^[\w.@-]+(?:\/[\w.@-]+)*\/[\w.-]+\.(?:ts|mjs|js|md|css|json|py|yml)$/;

for (const file of files) {
  const raw = readFileSync(file, "utf8");
  const text = prose(raw);
  const rel = relative(ROOT, file).replace(/\\/g, "/");

  for (const re of COUNTERS) {
    const hit = text.match(re);
    if (hit) fail(rel, "不要写死计数（" + hit[0] + "），改成命令或链接");
  }

  for (const m of text.matchAll(LINK)) {
    const target = m[1];
    if (/^(?:[a-z]+:|#)/i.test(target)) continue;
    if (!existsFrom(file, target)) fail(rel, "链接指向不存在的文件：" + target);
  }

  for (const m of text.matchAll(CODE)) {
    const token = m[1].trim();
    if (!PATHLIKE.test(token) || token.includes("*") || token.includes(" ")) continue;
    if (token.startsWith("@") || token.startsWith("npm ")) continue;
    if (!existsFrom(file, token)) fail(rel, "反引号里的路径不存在：" + token);
  }

  if (rel === "README.md" && /^##\s*还没做\s*$/m.test(text)) {
    fail(rel, "不要再维护「还没做」清单，状态只在 docs/status.md");
  }
}

// ---- 5. backlog / status 互相引用 ----
const backlogPath = join(ROOT, "docs/backlog.md");
const statusPath = join(ROOT, "docs/status.md");
const backlogText = readFileSync(backlogPath, "utf8");
const ids = new Set([...backlogText.matchAll(/\bP[0-9]-\d\d\b/g)].map((m) => m[0]));

const backlogRows = backlogText
  .split(/\r?\n/)
  .filter((line) => line.startsWith("| P") && line.split("|").length >= 7);

for (const row of backlogRows) {
  const cells = row.split("|").map((c) => c.trim());
  const id = cells[1];
  const acceptance = cells[4] ?? "";
  const state = cells[5] ?? "";
  if (!acceptance || acceptance === "—") fail("docs/backlog.md", id + " 缺少验收标准");
  if (!["未做", "进行", "完成", "受阻"].includes(state))
    fail("docs/backlog.md", id + " 状态不合法：" + state);
}
if (backlogRows.length === 0) fail("docs/backlog.md", "没解析到任何待办行（表格格式变了？）");

const statusRows = readFileSync(statusPath, "utf8")
  .split(/\r?\n/)
  .filter((line) => line.startsWith("|"))
  .filter((line) => {
    const cells = line.split("|").map((c) => c.trim());
    return cells[2]?.includes("⚠️");
  });
for (const row of statusRows) {
  const refs = row.match(/\bP[0-9]-\d\d\b/g) ?? [];
  const name = row.split("|")[1].trim();
  if (refs.length === 0) fail("docs/status.md", "⚠️ 行必须带 backlog 编号：" + name);
  for (const id of refs) {
    if (!ids.has(id)) fail("docs/status.md", "引用了不存在的待办：" + id);
  }
}

// ---- 6. docs 索引 ----
const indexText = readFileSync(join(ROOT, "docs/README.md"), "utf8");
const docsFiles = walkDocs(join(ROOT, "docs"))
  .map((p) => relative(join(ROOT, "docs"), p).replace(/\\/g, "/"))
  .filter((name) => name !== "README.md");
for (const name of docsFiles) {
  if (!indexText.includes("](" + name + ")")) fail("docs/README.md", "文档没有登记进索引：" + name);
}

if (errors.length > 0) {
  console.error("文档检查 FAIL");
  for (const error of errors) console.error("  - " + error);
  process.exit(1);
}
console.log("文档检查 PASS（" + files.length + " 篇，待办 " + ids.size + " 条）");
