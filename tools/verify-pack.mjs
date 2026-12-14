#!/usr/bin/env node
/**
 * 发布物验收：把五个 TS 包 npm pack 成 tarball，装进一个干净的临时工程，
 * 再用 Node import、类型检查与 CSS 导出解析证明「发出去的东西」真能用。
 * 不访问 registry（--offline）。先 npm run build。
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { npmCliPath } from "./npm-cli.mjs";

const ROOT = process.cwd();
const PACKAGES = ["protocol", "engine", "components-basic", "theme", "sdk-ts"];
const VERSION = "0.1.0-alpha";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  " + detail : ""));
};

function runNpm(args, cwd) {
  const result = spawnSync(process.execPath, [npmCliPath(), ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, npm_config_update_notifier: "false" },
  });
  if (result.status !== 0) {
    throw new Error("npm " + args.join(" ") + " 失败\n" + result.stdout + "\n" + result.stderr);
  }
  return result.stdout;
}

for (const dir of PACKAGES) {
  if (!existsSync(join(ROOT, "packages", dir, "dist", "index.js"))) {
    console.error("缺少 packages/" + dir + "/dist/index.js：先运行 npm run build");
    process.exit(1);
  }
}

const work = mkdtempSync(join(tmpdir(), "nl-pack-"));
const tarballs = join(work, "tarballs");
const consumer = join(work, "consumer");
mkdirSync(tarballs, { recursive: true });
mkdirSync(consumer, { recursive: true });
let failed = false;

try {
  const files = [];
  const byName = new Map();
  for (const dir of PACKAGES) {
    const out = runNpm(["pack", "--json", "--pack-destination", tarballs], join(ROOT, "packages", dir));
    const packed = JSON.parse(out.slice(out.indexOf("[")));
    const info = Array.isArray(packed) ? packed[0] : packed;
    files.push(info);
    byName.set(info.name, { ...info, dir });
  }
  check(
    "npm pack 产出五个 tarball",
    files.length === PACKAGES.length,
    files.map((f) => f.filename).join(", "),
  );

  for (const info of files) {
    const entries = info.files.map((f) => f.path);
    const hasIndex = entries.includes("dist/index.js");
    const hasReadme = entries.includes("README.md");
    const hasLicense = entries.includes("LICENSE");
    const leaked = entries.filter(
      (p) => p.startsWith("src/") || p.startsWith("test/") || p.endsWith(".tsbuildinfo"),
    );
    check(
      info.name + " 的 tarball 只带发布物",
      hasIndex && hasReadme && hasLicense && leaked.length === 0,
      "entries=" + entries.length + (leaked.length ? " 泄漏=" + leaked.join(",") : ""),
    );
  }

  const wanted = [
    "@nlframework/protocol",
    "@nlframework/engine",
    "@nlframework/components-basic",
    "@nlframework/theme",
    "@nlframework/sdk",
  ];
  const deps = {};
  for (const name of wanted) {
    const info = byName.get(name);
    deps[name] = "file:" + join(tarballs, info.filename).replace(/\\/g, "/");
  }
  writeFileSync(
    join(consumer, "package.json"),
    JSON.stringify(
      { name: "nl-pack-consumer", private: true, type: "module", version: "0.0.0", dependencies: deps },
      null,
      2,
    ),
  );
  runNpm(["install", "--offline", "--no-audit", "--no-fund", "--ignore-scripts"], consumer);
  check(
    "tarball 在干净工程里安装成功",
    wanted.every((n) => existsSync(join(consumer, "node_modules", n, "package.json"))),
  );

  const installed = JSON.parse(
    readFileSync(join(consumer, "node_modules", "@nlframework/engine", "package.json"), "utf8"),
  );
  check("安装到的版本是 " + VERSION, installed.version === VERSION, "v=" + installed.version);

  const smoke = join(consumer, "smoke.mjs");
  writeFileSync(
    smoke,
    [
      'import { existsSync } from "node:fs";',
      'import { fileURLToPath } from "node:url";',
      'import * as engine from "@nlframework/engine";',
      'import * as protocol from "@nlframework/protocol";',
      'import * as sdk from "@nlframework/sdk";',
      'import * as theme from "@nlframework/theme";',
      'import * as basic from "@nlframework/components-basic";',
      'import { readFileSync } from "node:fs";',
      "const fail = (m) => { console.error(m); process.exit(1); };",
      'if (typeof engine.Engine !== "function" || typeof engine.DomHost !== "function") fail("engine 导出缺失");',
      'if (typeof sdk.Sdk !== "function") fail("sdk 导出缺失");',
      'if (!basic.basicKinds || !basic.basicKinds.card) fail("basicKinds 导出缺失");',
      'if (typeof theme.createThemeController !== "function") fail("theme 导出缺失");',
      'if (!Array.isArray(protocol.EVENT_TYPES) && typeof protocol.EVENT_TYPES !== "object") fail("protocol 导出缺失");',
      'for (const spec of ["@nlframework/engine/styles.css", "@nlframework/sdk/styles.css", "@nlframework/components-basic/styles.css", "@nlframework/theme/themes/dark.css", "@nlframework/theme/themes/light.css", "@nlframework/theme/tokens.json"]) {',
      "  const path = fileURLToPath(import.meta.resolve(spec));",
      '  if (!existsSync(path)) fail("样式导出不存在：" + spec);',
      "}",
      'const tokens = JSON.parse(readFileSync(new URL(import.meta.resolve("@nlframework/theme/tokens.json")), "utf8"));',
      'if (!tokens || typeof tokens !== "object") fail("tokens.json 不可解析");',
      'console.log("SMOKE_OK");',
    ].join("\n"),
  );
  const smokeRun = spawnSync(process.execPath, [smoke], { cwd: consumer, encoding: "utf8" });
  check(
    "从安装后的包 import 与样式导出解析通过",
    smokeRun.status === 0 && smokeRun.stdout.includes("SMOKE_OK"),
    (smokeRun.stderr || smokeRun.stdout).trim().slice(0, 300),
  );

  const typecheck = join(consumer, "typecheck.ts");
  writeFileSync(
    typecheck,
    [
      'import { Engine, DomHost } from "@nlframework/engine";',
      'import { Sdk } from "@nlframework/sdk";',
      'import { basicKinds } from "@nlframework/components-basic";',
      'import { createThemeController, defineTheme } from "@nlframework/theme";',
      'import type { TreeDocument } from "@nlframework/protocol";',
      "const sdk = new Sdk();",
      'const doc: TreeDocument = sdk.document(sdk.app({ layout: [sdk.text({ text: "hi" })] }));',
      "const host = new DomHost();",
      "new Engine({ host, container: ({} as HTMLElement), kinds: basicKinds });",
      'createThemeController({ themes: [defineTheme({ name: "x", label: "X", href: "/x.css" })], defaultTheme: "x" });',
      "export const id: string = doc.root.id;",
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(consumer, "tsconfig.json"),
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          module: "NodeNext",
          moduleResolution: "NodeNext",
          strict: true,
          noEmit: true,
          skipLibCheck: true,
          lib: ["ES2022", "DOM", "DOM.Iterable"],
        },
        files: ["typecheck.ts"],
      },
      null,
      2,
    ),
  );
  const tsc = join(ROOT, "node_modules", "typescript", "bin", "tsc");
  const tc = spawnSync(process.execPath, [tsc, "-p", join(consumer, "tsconfig.json")], {
    cwd: consumer,
    encoding: "utf8",
  });
  check(
    "发布包的类型声明可用（tsc --noEmit）",
    tc.status === 0,
    (tc.stdout + tc.stderr).trim().slice(0, 500),
  );

  const bad = results.filter((r) => !r.ok);
  failed = bad.length > 0;
  console.log(failed ? "发布物验收 FAIL（" + bad.length + " 项）" : "发布物验收 PASS");
} catch (error) {
  failed = true;
  console.error(String(error instanceof Error ? (error.stack ?? error.message) : error));
} finally {
  if (failed) {
    console.error("产物留在：" + work);
  } else {
    rmSync(work, { recursive: true, force: true });
  }
}
if (failed) process.exit(1);
