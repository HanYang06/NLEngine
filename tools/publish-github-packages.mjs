#!/usr/bin/env node
/**
 * 把 scoped 运行时包同步发布到 GitHub Packages 的 npm registry（npm.pkg.github.com）。
 * 由 release.yml 在 npmjs 发布成功后调用；也可以手动回填某个 tag。
 * 需要 NODE_AUTH_TOKEN（GitHub token，权限 packages: write）。
 * GitHub Packages 的 npm registry 只接受 scoped 包，所以 create-nlframework 不在这里发。
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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
const token = process.env.NODE_AUTH_TOKEN ?? "";
if (!token) {
  console.error("需要 NODE_AUTH_TOKEN（GitHub token，权限 packages: write）");
  process.exit(1);
}

const names = RELEASE_DIRS.map((dir) => ({
  dir,
  name: JSON.parse(readFileSync(join(ROOT, "packages", dir, "package.json"), "utf8")).name,
}));
const scoped = names.filter(({ name }) => name.startsWith("@hanyang06/"));
const unscoped = names.filter(({ name }) => !name.startsWith("@hanyang06/"));
for (const { name } of unscoped) {
  console.log("跳过 " + name + "：GitHub Packages 的 npm registry 只接受 owner scope 的 scoped 包");
}

// 用临时 userconfig 把 @hanyang06 指到 GitHub Packages；不改 runner / 用户的 ~/.npmrc，
// 也不把 npmjs 的登录态带进来。token 走 env 展开，不写进磁盘文件。
const tempDir = mkdtempSync(join(tmpdir(), "nl-github-packages-"));
const userconfig = join(tempDir, ".npmrc");
writeFileSync(
  userconfig,
  "@hanyang06:registry=https://npm.pkg.github.com\n" +
    "//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}\n" +
    "always-auth=true\n",
);
const env = { ...process.env, NPM_CONFIG_USERCONFIG: userconfig, NODE_AUTH_TOKEN: token };

function npm(args, opts = {}) {
  return spawnSync(process.execPath, [npmCliPath(), ...args], {
    cwd: ROOT,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env,
    ...opts,
  });
}

function isPublished(name) {
  const result = npm(["view", name + "@" + version, "version", "--json"]);
  if (result.status === 0) return true;
  const text = String(result.stderr ?? "") + String(result.stdout ?? "");
  if (/E404|NotFound|not found/i.test(text)) return false;
  throw new Error("查看 GitHub Packages " + name + "@" + version + " 失败：\n" + text.slice(0, 1500));
}

try {
  for (const { name } of scoped) {
    if (isPublished(name)) {
      console.log("SKIP " + name + "@" + version + "（GitHub Packages 已存在）");
      continue;
    }
    console.log("PUBLISH " + name + "@" + version + " → GitHub Packages");
    const result = npm(
      [
        "publish",
        "--workspace",
        name,
        "--registry",
        "https://npm.pkg.github.com",
        "--tag",
        "latest",
        "--access",
        "public",
      ],
      { stdio: "inherit", encoding: undefined },
    );
    if (result.status !== 0) {
      console.error("GitHub Packages 发布失败：" + name + "@" + version + "（exit " + result.status + "）");
      process.exit(1);
    }
  }

  const deadline = Date.now() + 5 * 60 * 1000;
  for (;;) {
    const missing = scoped.filter(({ name }) => !isPublished(name));
    if (missing.length === 0) break;
    if (Date.now() > deadline) {
      console.error("发布后仍查不到 GitHub Packages 版本：" + missing.map(({ name }) => name).join(", "));
      process.exit(1);
    }
    console.log("等待 GitHub Packages 可见：" + missing.map(({ name }) => name).join(", "));
    await sleep(10000);
  }
  console.log("GitHub Packages 发布完成：" + scoped.length + " 个包 @" + version);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = scoped.map(({ name }) => "| `" + name + "` | `" + version + "` |").join("\n");
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      "## GitHub Packages（npm registry）\n\n| 包 | 版本 |\n| --- | --- |\n" + rows + "\n",
    );
  }
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
