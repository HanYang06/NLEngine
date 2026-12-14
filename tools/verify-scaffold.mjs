#!/usr/bin/env node
/**
 * 脚手架验收：npm pack 出 create 包与运行时包 → 安装 create 包的 tarball →
 * 用 npm exec 调它的 bin 在空目录生成 JS+Vite 工程 → 换成 tarball 依赖安装 →
 * vite build → 起 dev server → 真浏览器里点一遍（加一条、清空）。
 * 先 npm run build。需要网络安装 vite（NL 包用 tarball，不访问 registry）。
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
const VERSION = "0.1.0-alpha";
const RUNTIME = ["protocol", "engine", "components-basic", "theme", "sdk-ts"];
const ALL = [...RUNTIME, "create-nlframework"];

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
  let devServer = null;

  try {
    // 1. 六个 tarball
    const packed = {};
    for (const dir of ALL) {
      const out = runNpm(["pack", "--json", "--pack-destination", tarballs], join(ROOT, "packages", dir));
      const parsed = JSON.parse(out.slice(out.indexOf("[")));
      const info = Array.isArray(parsed) ? parsed[0] : parsed;
      packed[dir] = info;
    }
    expect(
      "npm pack 产出运行时与 create 包",
      ALL.every((dir) => packed[dir]?.filename),
    );
    const createEntries = packed["create-nlframework"].files.map((f) => f.path);
    expect(
      "create 包 tarball 带 bin 与 js 模板",
      createEntries.includes("dist/cli.js") && createEntries.some((p) => p.startsWith("templates/js/")),
    );

    // 2. 像用户一样安装 create 包并调用 bin（离线，只用 tarball）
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
    const scaffoldRun = spawnSync(
      process.execPath,
      [npmCliPath(), "exec", "--offline", "--", "create-nlframework", "demo-app"],
      { cwd: creator, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
    );
    const app = join(creator, "demo-app");
    expect(
      "npm exec 调用 create-nlframework 生成工程",
      scaffoldRun.status === 0 && existsSync(join(app, "package.json")),
      (scaffoldRun.stderr || scaffoldRun.stdout || "").trim().slice(0, 300),
    );
    expect(
      "生成的工程有 .gitignore 与 src/main.js",
      existsSync(join(app, ".gitignore")) && existsSync(join(app, "src", "main.js")),
    );
    const generatedPkg = JSON.parse(readFileSync(join(app, "package.json"), "utf8"));
    expect(
      "生成工程的依赖版本指向 " + VERSION,
      Object.values(generatedPkg.dependencies ?? {}).every((v) => v === VERSION),
      JSON.stringify(generatedPkg.dependencies),
    );

    // 3. 还没发 registry：把五个 @nl 依赖换成本地 tarball，其余（vite）从 registry 装。
    for (const dir of RUNTIME) {
      const info = packed[dir];
      generatedPkg.dependencies[info.name] = "file:" + join(tarballs, info.filename).replace(/\\/g, "/");
    }
    writeFileSync(join(app, "package.json"), JSON.stringify(generatedPkg, null, 2));
    runNpm(["install", "--no-audit", "--no-fund"], app);
    expect("生成工程安装成功（含 vite）", existsSync(join(app, "node_modules", "vite", "package.json")));

    // 4. 构建
    runNpm(["run", "build"], app);
    expect("npm run build 成功并产出 dist/index.html", existsSync(join(app, "dist", "index.html")));

    // 5. 起 dev server 并用真浏览器点一遍
    const port = await freePort();
    devServer = spawn(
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
    expect("vite dev server 就绪", ready, devLog.slice(-300));
    if (!ready) throw new Error("dev server 没起来：" + devLog.slice(-600));

    const { page, errors } = await openPage(browser, { width: 1000, height: 800 });
    await gotoRetry(page, base);
    const titled = await waitUntil(
      page,
      () => document.body.innerText.includes("NLFramework 起步"),
      "脚手架页面渲染出标题",
    );
    expect("引擎在浏览器里渲染出模板页面", titled);

    await page.locator("input").fill("来自脚手架的条目");
    await page.getByRole("button", { name: "添加" }).click();
    const added = await waitUntil(
      page,
      (text) => document.body.innerText.includes(text),
      "添加后出现新条目",
      "来自脚手架的条目",
    );
    expect("添加后列表出现新条目（sdk.data）", added);
    const countAdded = await page.evaluate(() => document.body.innerText.includes("共 3 项"));
    expect("计数随数据更新", countAdded);

    await page.getByRole("button", { name: "清空" }).click();
    const cleared = await waitUntil(
      page,
      () =>
        !document.body.innerText.includes("来自脚手架的条目") && document.body.innerText.includes("共 0 项"),
      "清空后列表为空",
    );
    expect("清空后列表为空且计数归零", cleared);
    expect("页面没有控制台错误", errors.length === 0, errors.join(" | ").slice(0, 400));
  } catch (error) {
    passed = false;
    throw error;
  } finally {
    if (devServer) devServer.kill();
    if (passed) {
      rmSync(work, { recursive: true, force: true });
    } else {
      console.error("脚手架产物留在：" + work);
    }
  }
});
