import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";

import { findBrowser } from "./browser.mjs";
const BROWSER = findBrowser();

const PORT = 5183;
const startServer = () =>
  spawn(process.execPath, ["apps/remote/server.mjs"], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: "ignore",
  });
let server = startServer();

/** 等到服务端真的在监听（比固定 sleep 稳） */
async function waitForHttp(timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch("http://127.0.0.1:" + PORT + "/apps/remote/index.html");
      if (res.ok) return true;
    } catch {
      /* 还没起来 */
    }
    await sleep(100);
  }
  return false;
}

/** 等服务端进程真的退出，避免端口没释放就重启 */
async function stopServer(child) {
  if (child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 3000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill();
  });
}

await waitForHttp();

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  " + detail : ""));
};

const browser = await chromium.launch({ executablePath: BROWSER, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  for (let i = 0; i < 60; i++) {
    try {
      await page.goto("http://127.0.0.1:" + PORT + "/", { waitUntil: "load" });
      break;
    } catch {
      await sleep(200);
    }
  }
  await page.waitForSelector(".nl-item", { timeout: 8000 });
  await page.waitForFunction(() => document.querySelectorAll(".nl-item").length === 5, null, {
    timeout: 6000,
  });

  const start = await page.locator(".nl-item").count();
  check("服务端发的树在浏览器里渲染出来", start === 5, "items=" + start);

  // 视口：浏览器 → 引擎 → WebSocket → Node 里的 SDK → data 回到树上
  let vpShown = false;
  try {
    await page.waitForFunction(
      () => (document.body.textContent ?? "").includes("服务端收到视口 1000×700"),
      null,
      { timeout: 6000 },
    );
    vpShown = true;
  } catch {
    vpShown = false;
  }
  check("服务端收到浏览器视口并改树", vpShown);

  await page.getByRole("button", { name: "+ 加一条（服务端处理）" }).click();
  await page.waitForFunction(() => document.querySelectorAll(".nl-item").length === 6, null, {
    timeout: 6000,
  });
  const added = await page.locator(".nl-item").count();
  check("点击回到服务端，再发数据回来", added === 6, start + " -> " + added);

  await page.screenshot({ path: "apps/remote/shot.png" });

  await page.getByRole("button", { name: "清空" }).click();
  await page.waitForFunction(() => document.querySelectorAll(".nl-item").length === 0, null, {
    timeout: 6000,
  });
  const cleared = await page.locator(".nl-item").count();
  check("服务端清空数据，浏览器跟着空", cleared === 0, "items=" + cleared);

  // 断开重连：杀掉服务端再拉起，浏览器自动重连；引擎版本对不上会回 resync，服务端按 expect 重发整棵树
  await stopServer(server);
  server = startServer();
  const up = await waitForHttp();
  let reconnected = 0;
  try {
    await page.waitForFunction(() => document.querySelectorAll(".nl-item").length === 5, {
      timeout: 10000,
    });
    reconnected = await page.locator(".nl-item").count();
  } catch {
    reconnected = await page.locator(".nl-item").count();
  }
  check("服务端重启后重新监听", up);
  check("断线重连后服务端重新发树", reconnected === 5, "items=" + reconnected);

  check("全程无 JS 报错", errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
  server.kill();
}

const failed = results.filter((r) => !r.ok);
console.log("\n" + (failed.length === 0 ? "ALL PASS" : failed.length + " FAILED"));
process.exit(failed.length === 0 ? 0 : 1);
