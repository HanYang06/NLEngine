#!/usr/bin/env node
/**
 * 脚手架验收：npm pack 出 create 包与运行时包 → 安装 create 包的 tarball →
 * 用 npm exec 调它的 bin 在空目录生成 JS / TS + Vite 工程 → 换成 tarball 依赖安装 →
 * vite build（TS 模板含 tsc --noEmit）→ 起 dev server → 真浏览器里点一遍（加一条、清空）。
 * 先 npm run build。需要网络安装 vite 与 typescript（NL 包用 tarball，不访问 registry）。
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { gotoRetry, openPage, runScript, waitUntil } from "./e2e.mjs";
import { npmCliPath } from "./npm-cli.mjs";

const ROOT = process.cwd();
const VERSION = "0.1.0-alpha.3";
const RUNTIME = ["protocol", "engine", "components-basic", "theme", "sdk-ts", "nlframework"];
const ALL = [...RUNTIME, "create-nlframework"];
const TEMPLATES = ["js", "ts"];

for (const dir of ALL) {
  const dist = dir === "create-nlframework" ? "dist/cli.js" : "dist/index.js";
  if (!existsSync(join(ROOT, "packages", dir, dist))) {
    console.error("缺少 packages/" + dir + "/" + dist + "：先运行 npm run build");
    process.exit(1);
  }
}

function runNpm(args, cwd) {
  const result = spawnSync(process.execPath, [npmCliPath(), ...args], {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, npm_config_update_notifier: "false" },
  });
  if (result.status !== 0) {
    throw new Error(
      "npm " + args.join(" ") + " 失败\n" + (result.stdout ?? "") + "\n" + (result.stderr ?? ""),
    );
  }
  return result.stdout ?? "";
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

await runScript("verify-scaffold", async ({ browser, check }) => {
  const work = mkdtempSync(join(tmpdir(), "nl-scaffold-"));
  const tarballs = join(work, "tarballs");
  const creator = join(work, "creator");
  mkdirSync(tarballs, { recursive: true });
  mkdirSync(creator, { recursive: true });
  writeFileSync(
    join(creator, "package.json"),
    JSON.stringify({ name: "nl-scaffold-creator", private: true, type: "module", version: "0.0.0" }),
  );

  let passed = true;
  const expect = (name, ok, detail = "") => {
    if (!ok) passed = false;
    check(name, ok, detail);
  };

  async function verifyTemplate(template, target) {
    const tag = "[" + template + "] ";
    const scaffoldRun = spawnSync(
      process.execPath,
      [npmCliPath(), "exec", "--offline", "--", "create-nlframework", target, "--template", template],
      { cwd: creator, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
    );
    const app = join(creator, target);
    expect(
      tag + "npm exec 调用 create-nlframework 生成工程",
      scaffoldRun.status === 0 && existsSync(join(app, "package.json")),
      (scaffoldRun.stderr || scaffoldRun.stdout || "").trim().slice(0, 300),
    );
    expect(
      tag + "生成的工程有 .gitignore 与入口",
      existsSync(join(app, ".gitignore")) &&
        existsSync(join(app, "src", template === "ts" ? "main.ts" : "main.js")),
    );
    if (template === "ts") {
      expect(tag + "ts 模板带 tsconfig.json", existsSync(join(app, "tsconfig.json")));
    }
    const generatedPkg = JSON.parse(readFileSync(join(app, "package.json"), "utf8"));
    expect(
      tag + "依赖版本指向 " + VERSION,
      Object.values(generatedPkg.dependencies ?? {}).every((v) => v === VERSION),
      JSON.stringify(generatedPkg.dependencies),
    );

    // 模板只声明聚合入口；还没发 registry，用 overrides 把它的五个传递依赖换成本地 tarball。
    const scopedDeps = Object.keys(generatedPkg.dependencies ?? {}).filter((name) =>
      name.startsWith("@hanyang06/"),
    );
    expect(
      tag + "模板只声明聚合依赖 @hanyang06/nlframework",
      scopedDeps.length === 1 && scopedDeps[0] === "@hanyang06/nlframework",
      JSON.stringify(generatedPkg.dependencies),
    );
    const aggregate = packed["nlframework"];
    generatedPkg.dependencies["@hanyang06/nlframework"] =
      "file:" + join(tarballs, aggregate.filename).replace(/\\/g, "/");
    generatedPkg.overrides = {};
    for (const dir of RUNTIME) {
      if (dir === "nlframework") continue;
      const info = packed[dir];
      generatedPkg.overrides[info.name] = "file:" + join(tarballs, info.filename).replace(/\\/g, "/");
    }
    writeFileSync(join(app, "package.json"), JSON.stringify(generatedPkg, null, 2));
    runNpm(["install", "--no-audit", "--no-fund"], app);
    expect(tag + "生成工程安装成功", existsSync(join(app, "node_modules", "vite", "package.json")));
    expect(
      tag + "聚合依赖带上了五个运行时子包",
      RUNTIME.every((dir) => existsSync(join(app, "node_modules", packed[dir].name, "package.json"))),
      JSON.stringify(RUNTIME.map((dir) => packed[dir].name)),
    );

    runNpm(["run", "build"], app);
    expect(tag + "npm run build 成功并产出 dist/index.html", existsSync(join(app, "dist", "index.html")));

    const port = await freePort();
    const devServer = spawn(
      process.execPath,
      [
        join(app, "node_modules", "vite", "bin", "vite.js"),
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--strictPort",
      ],
      { cwd: app, stdio: ["ignore", "pipe", "pipe"] },
    );
    let devLog = "";
    devServer.stdout.on("data", (chunk) => (devLog += chunk));
    devServer.stderr.on("data", (chunk) => (devLog += chunk));
    const base = "http://127.0.0.1:" + port + "/";
    let ready = false;
    try {
      for (let i = 0; i < 120; i += 1) {
        try {
          const response = await fetch(base);
          if (response.ok) {
            ready = true;
            break;
          }
        } catch {
          /* server 可能还没起来 */
        }
        await sleep(250);
      }
      expect(tag + "vite dev server 就绪", ready, devLog.slice(-300));
      if (!ready) throw new Error(tag + "dev server 没起来：" + devLog.slice(-600));

      const { page, errors } = await openPage(browser, { width: 1000, height: 800 });
      await gotoRetry(page, base);
      const titled = await waitUntil(
        page,
        () => document.body.innerText.includes("NLFramework 起步"),
        tag + "脚手架页面渲染出标题",
      );
      expect(tag + "引擎在浏览器里渲染出模板页面", titled);

      await page.locator("input").fill("来自脚手架的条目");
      await page.getByRole("button", { name: "添加" }).click();
      const added = await waitUntil(
        page,
        (text) => document.body.innerText.includes(text),
        tag + "添加后出现新条目",
        "来自脚手架的条目",
      );
      expect(tag + "添加后列表出现新条目（sdk.data）", added);
      const countAdded = await page.evaluate(() => document.body.innerText.includes("共 3 项"));
      expect(tag + "计数随数据更新", countAdded);

      await page.getByRole("button", { name: "清空" }).click();
      const cleared = await waitUntil(
        page,
        () =>
          !document.body.innerText.includes("来自脚手架的条目") &&
          document.body.innerText.includes("共 0 项"),
        tag + "清空后列表为空",
      );
      expect(tag + "清空后列表为空且计数归零", cleared);
      expect(tag + "页面没有控制台错误", errors.length === 0, errors.join(" | ").slice(0, 400));
    } finally {
      devServer.kill();
    }
  }

  let packed = {};
  try {
    for (const dir of ALL) {
      const out = runNpm(["pack", "--json", "--pack-destination", tarballs], join(ROOT, "packages", dir));
      const parsed = JSON.parse(out.slice(out.indexOf("[")));
      packed[dir] = Array.isArray(parsed) ? parsed[0] : parsed;
    }
    expect(
      "npm pack 产出运行时与 create 包",
      ALL.every((dir) => packed[dir]?.filename),
    );
    const createEntries = packed["create-nlframework"].files.map((f) => f.path);
    expect(
      "create 包 tarball 带 bin、js 与 ts 模板",
      createEntries.includes("dist/cli.js") &&
        createEntries.some((p) => p.startsWith("templates/js/")) &&
        createEntries.some((p) => p.startsWith("templates/ts/")),
    );

    // 像用户一样安装 create 包并调用 bin（离线，只用 tarball）
    runNpm(
      [
        "install",
        "--offline",
        "--no-audit",
        "--no-fund",
        join(tarballs, packed["create-nlframework"].filename),
      ],
      creator,
    );
    const bin = join(
      creator,
      "node_modules",
      ".bin",
      process.platform === "win32" ? "create-nlframework.cmd" : "create-nlframework",
    );
    expect("create 包安装后 .bin 入口存在", existsSync(bin));
    const helpRun = spawnSync(
      process.execPath,
      [npmCliPath(), "exec", "--offline", "--", "create-nlframework", "--help"],
      { cwd: creator, encoding: "utf8" },
    );
    expect(
      "create --help 列出 js 与 ts 模板",
      helpRun.status === 0 &&
        helpRun.stdout.includes("js") &&
        helpRun.stdout.includes("ts") &&
        helpRun.stdout.includes("--name") &&
        helpRun.stdout.includes("--yes"),
      (helpRun.stderr || "").trim().slice(0, 200),
    );

    for (const template of TEMPLATES) {
      await verifyTemplate(template, "demo-" + template);
    }

    // 目录名不能当 npm 包名时，--name 仍能显式指定 package.json 的 name。
    const nameRun = spawnSync(
      process.execPath,
      [
        npmCliPath(),
        "exec",
        "--offline",
        "--",
        "create-nlframework",
        "UPPER-Dir",
        "--template",
        "ts",
        "--name",
        "nlframework-upper",
      ],
      { cwd: creator, encoding: "utf8" },
    );
    const upperPkg = join(creator, "UPPER-Dir", "package.json");
    let upperName = "";
    if (existsSync(upperPkg)) upperName = JSON.parse(readFileSync(upperPkg, "utf8")).name;
    expect(
      "--name 允许目录名不合法时显式指定包名",
      nameRun.status === 0 && upperName === "nlframework-upper",
      upperName || (nameRun.stderr || "").slice(0, 200),
    );
  } catch (error) {
    passed = false;
    throw error;
  } finally {
    if (passed) {
      rmSync(work, { recursive: true, force: true });
    } else {
      console.error("脚手架产物留在：" + work);
    }
  }
});
