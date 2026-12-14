#!/usr/bin/env node
/**
 * 发布脚本：由 .github/workflows/release.yml 在 tag（v<version>）上调用。
 * 顺序按依赖：protocol → engine → components-basic → theme → sdk → create-nlframework。
 * 身份用 npm Trusted Publishing（GitHub OIDC），不需要 NPM_TOKEN。
 * 已存在的版本会跳过，失败的 workflow 重跑可以从断点继续。
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { checkRelease, RELEASE_DIRS } from "./check-release.mjs";
import { npmCliPath } from "./npm-cli.mjs";

const ROOT = process.cwd();
const tag = process.argv[2] ?? process.env.RELEASE_TAG ?? "";
const checked = checkRelease(ROOT, tag);
if (checked.errors.length > 0) {
  console.error("发布前检查 FAIL");
  for (const error of checked.errors) console.error("  - " + error);
  process.exit(1);
}
const version = checked.version;
// 0.1.0 稳定版之前，latest 指向最新 alpha：用户 npm i 与 npm create ...@latest 直接拿到新版本。
// npm 要求发布 prerelease 时显式给 --tag，所以不能省。
const DIST_TAG = "latest";

function runNpm(args, opts = {}) {
  return spawnSync(process.execPath, [npmCliPath(), ...args], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    ...opts,
  });
}

function isPublished(name) {
  const result = runNpm(["view", name + "@" + version, "version", "--json", "--prefer-online"]);
  if (result.status === 0) return true;
  const text = String(result.stderr ?? "") + String(result.stdout ?? "");
  if (/E404|NotFound|not found/i.test(text)) return false;
  throw new Error("npm view " + name + "@" + version + " 失败：\n" + text.slice(0, 1200));
}

const names = RELEASE_DIRS.map((dir) => ({
  dir,
  name: JSON.parse(readFileSync(join(ROOT, "packages", dir, "package.json"), "utf8")).name,
}));

for (const { name } of names) {
  if (isPublished(name)) {
    console.log("SKIP " + name + "@" + version + "（已存在）");
    continue;
  }
  console.log("PUBLISH " + name + "@" + version + " → " + DIST_TAG);
  const result = runNpm(["publish", "--workspace", name, "--tag", DIST_TAG, "--access", "public"], {
    stdio: "inherit",
    encoding: undefined,
  });
  if (result.status !== 0) {
    console.error("发布失败：" + name + "@" + version + "（exit " + result.status + "）");
    process.exit(1);
  }
}

// registry 传播需要时间（首版实测几分钟）；给所有包一个总等待窗口。
const deadline = Date.now() + 8 * 60 * 1000;
for (;;) {
  const missing = names.filter(({ name }) => !isPublished(name));
  if (missing.length === 0) break;
  if (Date.now() > deadline) {
    console.error("发布后仍有版本在 registry 查不到：" + missing.map((entry) => entry.name).join(", "));
    process.exit(1);
  }
  console.log("等待 registry 可见：" + missing.map((entry) => entry.name).join(", "));
  await sleep(10000);
}

for (const { name } of names) {
  const view = runNpm(["view", name, "dist-tags", "--json", "--prefer-online"]);
  let tags = {};
  try {
    tags = JSON.parse(String(view.stdout));
  } catch {
    /* 下面把原始输出打出来 */
  }
  console.log(name + " dist-tags: " + JSON.stringify(tags));
  if (tags.latest !== version) {
    console.error("latest dist-tag 不是 " + version + "：" + name + " → " + JSON.stringify(tags));
    process.exit(1);
  }
}

console.log("发布完成：" + tag + "（" + names.length + " 个包）");
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = names
    .map(({ name }) => "| `" + name + "` | `" + version + "` | `" + DIST_TAG + "` |")
    .join("\n");
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    "## 已发布 " + tag + "\n\n| 包 | 版本 | dist-tag |\n| --- | --- | --- |\n" + rows + "\n",
  );
}
