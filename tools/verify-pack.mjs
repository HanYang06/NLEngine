#!/usr/bin/env node
/**
 * 发布物验收：把各个运行时包 npm pack 成 tarball，装进一个干净的临时工程，
 * 再用 Node import、类型检查与 CSS 导出解析证明「发出去的东西」真能用。
 * 不访问 registry（--offline）。先 npm run build。
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { npmCliPath } from "./npm-cli.mjs";

const ROOT = process.cwd();
const PACKAGES = ["protocol", "engine", "components-basic", "theme", "sdk-ts", "nlframework"];
const VERSION = "0.1.0-alpha.3";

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
    "npm pack 产出六个运行时 tarball",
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
    "@hanyang06/protocol",
    "@hanyang06/engine",
    "@hanyang06/components-basic",
    "@hanyang06/theme",
    "@hanyang06/sdk",
    "@hanyang06/nlframework",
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
    readFileSync(join(consumer, "node_modules", "@hanyang06/engine", "package.json"), "utf8"),
  );
  check("安装到的版本是 " + VERSION, installed.version === VERSION, "v=" + installed.version);

  const smoke = join(consumer, "smoke.mjs");
  writeFileSync(
    smoke,
    [
      'import { existsSync } from "node:fs";',
      'import { fileURLToPath } from "node:url";',
      'import * as engine from "@hanyang06/engine";',
      'import * as protocol from "@hanyang06/protocol";',
      'import * as sdk from "@hanyang06/sdk";',
      'import * as theme from "@hanyang06/theme";',
      'import * as basic from "@hanyang06/components-basic";',
      'import * as aggregate from "@hanyang06/nlframework";',
      'import { readFileSync } from "node:fs";',
      "const fail = (m) => { console.error(m); process.exit(1); };",
      'if (typeof engine.Engine !== "function" || typeof engine.DomHost !== "function") fail("engine 导出缺失");',
      'if (typeof sdk.Sdk !== "function") fail("sdk 导出缺失");',
      'if (!basic.basicKinds || !basic.basicKinds.card) fail("basicKinds 导出缺失");',
      'if (typeof theme.createThemeController !== "function") fail("theme 导出缺失");',
      'if (!Array.isArray(protocol.EVENT_TYPES) && typeof protocol.EVENT_TYPES !== "object") fail("protocol 导出缺失");',
      'if (aggregate.Engine !== engine.Engine || aggregate.Sdk !== sdk.Sdk) fail("聚合入口导出缺失");',
      'if (aggregate.basicKinds !== basic.basicKinds) fail("聚合入口 basicKinds 缺失");',
      'if (aggregate.EVENT_TYPES !== protocol.EVENT_TYPES) fail("聚合入口 protocol 命名空间缺失");',
      'for (const spec of ["@hanyang06/engine/styles.css", "@hanyang06/sdk/styles.css", "@hanyang06/components-basic/styles.css", "@hanyang06/theme/themes/dark.css", "@hanyang06/theme/themes/light.css", "@hanyang06/theme/tokens.json", "@hanyang06/nlframework/styles.css", "@hanyang06/nlframework/themes/light.css", "@hanyang06/nlframework/themes/dark.css"]) {',
      "  const path = fileURLToPath(import.meta.resolve(spec));",
      '  if (!existsSync(path)) fail("样式导出不存在：" + spec);',
      "}",
      'const tokens = JSON.parse(readFileSync(new URL(import.meta.resolve("@hanyang06/theme/tokens.json")), "utf8"));',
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
      'import { Engine, DomHost } from "@hanyang06/engine";',
      'import { Sdk } from "@hanyang06/sdk";',
      'import { basicKinds } from "@hanyang06/components-basic";',
      'import { createThemeController, defineTheme } from "@hanyang06/theme";',
      'import type { TreeDocument } from "@hanyang06/protocol";',
      'import { Engine as AggregateEngine, Sdk as AggregateSdk, basicKinds as aggregateKinds } from "@hanyang06/nlframework";',
      'import type { TreeDocument as AggregateTreeDocument } from "@hanyang06/nlframework/protocol";',
      'import { renderToHtml } from "@hanyang06/nlframework/ssr";',
      'import { buildStaticTree, serializeTreeDocument } from "@hanyang06/nlframework/build";',
      "const sdk = new Sdk();",
      'const doc: TreeDocument = sdk.document(sdk.app({ layout: [sdk.text({ text: "hi" })] }));',
      "const host = new DomHost();",
      "new Engine({ host, container: ({} as HTMLElement), kinds: basicKinds });",
      'createThemeController({ themes: [defineTheme({ name: "x", label: "X", href: "/x.css" })], defaultTheme: "x" });',
      "export const id: string = doc.root.id;",
      "const aggregateSdk = new AggregateSdk();",
      'const aggregateDoc: AggregateTreeDocument = aggregateSdk.document(aggregateSdk.app({ layout: [aggregateSdk.text({ text: "hi" })] }));',
      "new AggregateEngine({ host, container: ({} as HTMLElement), kinds: aggregateKinds });",
      "export const aggregateId: string = aggregateDoc.root.id;",
      "export const aggregateHtml: string = renderToHtml(aggregateDoc);",
      'export const staticTree = buildStaticTree((s) => s.app({ layout: [s.text({ text: "static" })] }));',
      "export const stableJson: string = serializeTreeDocument(staticTree);",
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

  // 只声明一个聚合依赖，验证 npm 会把它背后的运行时包全部装齐，并可经根入口与子路径使用。
  const single = join(work, "single");
  mkdirSync(single, { recursive: true });
  const aggregateName = "@hanyang06/nlframework";
  const aggregateInfo = byName.get(aggregateName);
  const aggregateManifest = JSON.parse(
    readFileSync(join(ROOT, "packages", "nlframework", "package.json"), "utf8"),
  );
  const aggregateDeps = Object.keys(aggregateManifest.dependencies ?? {}).sort();
  check(
    "聚合入口声明五个运行时依赖",
    JSON.stringify(aggregateDeps) === JSON.stringify(wanted.filter((name) => name !== aggregateName).sort()),
    aggregateDeps.join(", "),
  );
  const overrides = {};
  for (const name of wanted) {
    if (name === aggregateName) continue;
    overrides[name] = "file:" + join(tarballs, byName.get(name).filename).replace(/\\/g, "/");
  }
  writeFileSync(
    join(single, "package.json"),
    JSON.stringify(
      {
        name: "nl-pack-single-consumer",
        private: true,
        type: "module",
        version: "0.0.0",
        dependencies: {
          [aggregateName]: "file:" + join(tarballs, aggregateInfo.filename).replace(/\\/g, "/"),
        },
        overrides,
      },
      null,
      2,
    ),
  );
  runNpm(["install", "--offline", "--no-audit", "--no-fund", "--ignore-scripts"], single);
  check(
    "只声明一个聚合依赖，干净工程装齐聚合入口和五个运行时包",
    wanted.every((name) => existsSync(join(single, "node_modules", name, "package.json"))),
    wanted.join(", "),
  );

  const aggregateSmoke = join(single, "smoke.mjs");
  writeFileSync(
    aggregateSmoke,
    [
      'import { existsSync } from "node:fs";',
      'import { fileURLToPath } from "node:url";',
      'import * as nl from "@hanyang06/nlframework";',
      'import * as engine from "@hanyang06/nlframework/engine";',
      'import * as sdk from "@hanyang06/nlframework/sdk";',
      'import * as protocol from "@hanyang06/nlframework/protocol";',
      'import * as theme from "@hanyang06/nlframework/theme";',
      'import * as basic from "@hanyang06/nlframework/components-basic";',
      'import { renderToHtml } from "@hanyang06/nlframework/ssr";',
      'import { buildStaticTree, serializeTreeDocument } from "@hanyang06/nlframework/build";',
      "const fail = (m) => { console.error(m); process.exit(1); };",
      'if (nl.Engine !== engine.Engine) fail("根入口 Engine 与 engine 子路径不一致");',
      'if (nl.Sdk !== sdk.Sdk) fail("根入口 Sdk 与 sdk 子路径不一致");',
      'if (nl.sdk.Handle !== sdk.Handle) fail("sdk 命名空间不完整");',
      'if (nl.protocol.EVENT_TYPES !== protocol.EVENT_TYPES) fail("protocol 命名空间不完整");',
      'if (nl.createThemeController !== theme.createThemeController) fail("根入口 theme 导出缺失");',
      'if (nl.basicKinds !== basic.basicKinds) fail("根入口 basicKinds 缺失");',
      "const ssrSdk = new sdk.Sdk();",
      'const ssrDoc = ssrSdk.document(ssrSdk.app({ layout: [ssrSdk.text({ text: "SSR_SMOKE" })] }));',
      'if (!renderToHtml(ssrDoc).includes("SSR_SMOKE")) fail("SSR 子路径渲染缺失");',
      'const builtTree = buildStaticTree((s) => s.app({ layout: [s.text({ text: "STATIC_SMOKE" })] }));',
      'if (!serializeTreeDocument(builtTree).includes("STATIC_SMOKE")) fail("静态 tree 子路径构建缺失");',
      'if (engine.validateTreeDocument(builtTree).length) fail("静态 tree 子路径校验缺失");',
      'for (const spec of ["@hanyang06/nlframework/styles.css", "@hanyang06/nlframework/themes/light.css", "@hanyang06/nlframework/themes/dark.css"]) {',
      "  if (!existsSync(fileURLToPath(import.meta.resolve(spec)))) fail('聚合样式导出不存在：' + spec);",
      "}",
      'console.log("AGGREGATE_SMOKE_OK");',
    ].join("\n"),
  );
  const aggregateRun = spawnSync(process.execPath, [aggregateSmoke], { cwd: single, encoding: "utf8" });
  check(
    "只装聚合入口时根入口、七个子路径（含 SSR / build）与样式导出都可用",
    aggregateRun.status === 0 && aggregateRun.stdout.includes("AGGREGATE_SMOKE_OK"),
    (aggregateRun.stderr || aggregateRun.stdout).trim().slice(0, 400),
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
