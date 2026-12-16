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
 * 7. package.json 里的 verify* 脚本必须在 README 出现
 * 8. 每篇 docs 文档只能有一个 H1
 * 9. backlog 编号只出现在 status / backlog / history
 * 10. 当前队列只保留未完成项，完成项移进 history/backlog-archive.md
 * 11. docs 根目录只放 README / status / backlog，其余文档分栏目
 * 12. reference / design / process 的每篇文档至少有一条来自其他文档的入链
 * 13. 带 #anchor 的 markdown 链接必须对得上目标标题
 * 14. 禁止“一句话”式小节
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function checkDocs(root) {
  const errors = [];
  const fail = (file, message) => errors.push(file + "：" + message);

  const walkDocs = (dir) =>
    existsSync(dir)
      ? readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
          const full = join(dir, entry.name);
          if (entry.isDirectory()) return walkDocs(full);
          return entry.name.endsWith(".md") ? [full] : [];
        })
      : [];

  const docsMarkdown = walkDocs(join(root, "docs"));
  const docsNames = new Set(docsMarkdown.map((p) => relative(join(root, "docs"), p).replace(/\\/g, "/")));
  const inbound = new Map();
  const files = [join(root, "README.md"), ...docsMarkdown];

  /** 去掉围栏代码块，避免把示例里的路径当成真路径 */
  function prose(text) {
    const out = [];
    let fenced = false;
    for (const line of text.split(/\r?\n/)) {
      if (/^\s*\x60\x60\x60/.test(line)) {
        fenced = !fenced;
        out.push("");
        continue;
      }
      out.push(fenced ? "" : line);
    }
    return out.join("\n");
  }

  const resolveFrom = (file, spec) => {
    const cleaned = spec.split("#")[0].split("?")[0];
    if (!cleaned) return file;
    const candidates = [resolve(root, cleaned), resolve(dirname(file), cleaned)];
    return candidates.find((p) => existsSync(p));
  };

  const existsFrom = (file, spec) => resolveFrom(file, spec) !== undefined;

  const slugOf = (line) =>
    line
      .replace(/^#+\s*/, "")
      .replace(/`([^`]*)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replace(/\s+/g, "-");

  // ---- 1. 硬编码计数 ----
  const COUNTERS = [/\d+\s*个单测/, /\d+\s*项端到端/, /\d+\s*个用例/];
  // ---- 2. 链接 ----
  const LINK = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  // ---- 3. 反引号里的路径 ----
  const CODE = /\x60([^\x60\n]+)\x60/g;
  // 只查「带目录的、带已知扩展名的」路径：裸文件名（kinds.json）和目录（packages/x/test）不算。
  const PATHLIKE = /^[\w.@-]+(?:\/[\w.@-]+)*\/[\w.-]+\.(?:ts|mjs|js|md|css|json|py|yml)$/;

  let readmeRaw = "";
  for (const file of files) {
    const raw = readFileSync(file, "utf8");
    const text = prose(raw);
    const rel = relative(root, file).replace(/\\/g, "/");
    if (rel === "README.md") {
      readmeRaw = raw;
    }
    if (rel.startsWith("docs/")) {
      const h1 = text.match(/^# .+$/gm) ?? [];
      if (h1.length !== 1) fail(rel, "必须且只能有一个一级标题（H1），现在有 " + h1.length + " 个");
      const docsRel = rel.slice("docs/".length);
      const isHistory = docsRel.startsWith("history/");
      if (docsRel !== "status.md" && docsRel !== "backlog.md" && !isHistory) {
        const pids = [...new Set(text.match(/\bP\d-\d\d\b/g) ?? [])];
        if (pids.length > 0) fail(rel, "当前文档不要引用 backlog 编号（会随状态过期）：" + pids.join("、"));
      }
      if (
        docsRel !== "README.md" &&
        docsRel !== "status.md" &&
        docsRel !== "backlog.md" &&
        !/^(?:reference|design|process|history|skills)\//.test(docsRel)
      ) {
        fail(
          rel,
          "文档不在约定的栏目里：根目录只放 README.md / status.md / backlog.md，其余放进 reference/、design/、process/、history/ 或 skills/",
        );
      }
      if (/^#{2,4}\s+一句话/m.test(text)) fail(rel, "不要写“一句话”式小节，直接写结论");
    }

    for (const re of COUNTERS) {
      const hit = text.match(re);
      if (hit) fail(rel, "不要写死计数（" + hit[0] + "），改成命令或链接");
    }

    for (const m of text.matchAll(LINK)) {
      const target = m[1];
      if (/^(?:[a-z]+:|#)/i.test(target)) continue;
      const resolved = resolveFrom(file, target);
      if (!resolved) {
        fail(rel, "链接指向不存在的文件：" + target);
        continue;
      }
      const hashIndex = target.indexOf("#");
      if (hashIndex !== -1 && resolved.endsWith(".md")) {
        const anchor = target.slice(hashIndex + 1).split("?")[0];
        if (anchor) {
          const targetText = prose(readFileSync(resolved, "utf8"));
          const anchors = targetText
            .split(/\r?\n/)
            .filter((line) => /^#{1,6}\s/.test(line))
            .map(slugOf);
          if (!anchors.includes(anchor.toLowerCase())) fail(rel, "链接锚点不存在：" + target);
        }
      }
      if (rel.startsWith("docs/") && rel !== "docs/README.md") {
        const targetRel = relative(join(root, "docs"), resolved).replace(/\\/g, "/");
        const sourceRel = rel.slice("docs/".length);
        if (!targetRel.startsWith("..") && docsNames.has(targetRel) && targetRel !== sourceRel) {
          if (!inbound.has(targetRel)) inbound.set(targetRel, new Set());
          inbound.get(targetRel).add(sourceRel);
        }
      }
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

  for (const docsRel of docsNames) {
    if (docsRel === "README.md" || docsRel.startsWith("history/")) continue;
    if (!/^(?:reference|design|process)\//.test(docsRel)) continue;
    if (!inbound.has(docsRel)) {
      fail("docs/" + docsRel, "没有来自其他文档的入链：至少在一篇相关文档里链接它，不能只靠 docs/README.md");
    }
  }

  // ---- 5. backlog / status 互相引用 ----
  const backlogText = readFileSync(join(root, "docs/backlog.md"), "utf8");
  const archiveFile = join(root, "docs/history/backlog-archive.md");
  const archiveText = existsSync(archiveFile) ? readFileSync(archiveFile, "utf8") : "";
  const ids = new Set([...(backlogText + "\n" + archiveText).matchAll(/\bP[0-9]-\d\d\b/g)].map((m) => m[0]));

  // 编号可以是 P 编号，也可以是新事项的描述性 slug（见 backlog 使用规则）；只排除表头和分隔行。
  const backlogRows = backlogText
    .split(/\r?\n/)
    .filter((line) => line.startsWith("|") && line.split("|").length >= 7)
    .filter((line) => {
      const id = line.split("|")[1].trim();
      return id !== "" && id !== "编号" && !/^-+$/.test(id);
    });

  for (const row of backlogRows) {
    const cells = row.split("|").map((c) => c.trim());
    const id = cells[1];
    const acceptance = cells[4] ?? "";
    const state = cells[5] ?? "";
    if (!acceptance || acceptance === "—") fail("docs/backlog.md", id + " 缺少验收标准");
    if (state === "完成")
      fail("docs/backlog.md", id + " 已完成，应移到 docs/history/backlog-archive.md，不要留在当前队列");
    else if (!["未做", "进行", "受阻"].includes(state)) fail("docs/backlog.md", id + " 状态不合法：" + state);
  }
  if (backlogRows.length === 0 && !backlogText.includes("当前没有未完成的待办"))
    fail("docs/backlog.md", "没解析到任何待办行（表格格式变了？）");

  const statusRows = readFileSync(join(root, "docs/status.md"), "utf8")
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
  }
  const statusText = readFileSync(join(root, "docs/status.md"), "utf8");
  for (const m of statusText.matchAll(/\bP[0-9]-\d\d\b/g)) {
    if (!ids.has(m[0])) fail("docs/status.md", "引用了不存在的待办：" + m[0]);
  }

  // ---- 6. docs 索引 ----
  const indexText = readFileSync(join(root, "docs/README.md"), "utf8");
  const docsFiles = walkDocs(join(root, "docs"))
    .map((p) => relative(join(root, "docs"), p).replace(/\\/g, "/"))
    .filter((name) => name !== "README.md");
  for (const name of docsFiles) {
    if (!indexText.includes("](" + name + ")")) fail("docs/README.md", "文档没有登记进索引：" + name);
  }

  // ---- 7. 验收脚本与 README 同步 ----
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const verifyScripts = Object.keys(pkg.scripts ?? {}).filter(
    (name) => name === "verify" || name.startsWith("verify:"),
  );
  for (const name of verifyScripts) {
    if (!readmeRaw.includes("npm run " + name)) {
      fail("README.md", "验收脚本没有在 README 出现：npm run " + name);
    }
  }

  return { errors, files: files.length, backlog: ids.size };
}

function main() {
  const result = checkDocs(process.cwd());
  if (result.errors.length > 0) {
    console.error("文档检查 FAIL");
    for (const error of result.errors) console.error("  - " + error);
    process.exit(1);
  }
  console.log("文档检查 PASS（" + result.files + " 篇，待办 " + result.backlog + " 条）");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
