import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { findBrowser } from "./browser.mjs";

let currentPage = null;

function stopChild(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    const timer = setTimeout(resolve, 3000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill();
  });
}

/** 启动 serve / remote server；PORT=0 时由 OS 分配，READY 行带回真实地址。 */
export async function startServer(script, env = {}) {
  const child = spawn(process.execPath, [script], {
    env: { ...process.env, PORT: "0", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  let out = "";
  let err = "";
  child.stderr.on("data", (chunk) => (err += chunk));

  return await new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error("server 启动超时：" + script + (err ? "\n" + err : "")));
    }, 8000);
    const scan = () => {
      const match = out.match(/READY (http:\/\/127\.0\.0\.1:(\d+)\S*)/);
      if (!match || settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        base: match[1].replace(/\/$/, ""),
        port: Number(match[2]),
        child,
        stop: () => stopChild(child),
      });
    };
    child.stdout.on("data", (chunk) => {
      out += chunk;
      scan();
    });
    child.on("exit", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error("server 提前退出(" + code + ")：" + script + (err ? "\n" + err : "")));
    });
    scan();
  });
}

export async function withServer(script, fn, env = {}) {
  const server = await startServer(script, env);
  try {
    return await fn(server);
  } finally {
    await server.stop();
  }
}

export async function openPage(browser, viewport = { width: 1000, height: 700 }) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  currentPage = page;
  return { page, errors };
}

/** 启动中的 server 可能还没接受连接；只重试导航，不靠固定 sleep 断言。 */
export async function gotoRetry(page, url, attempts = 40, gap = 150) {
  for (let i = 0; i < attempts; i++) {
    try {
      await page.goto(url, { waitUntil: "load" });
      return true;
    } catch {
      await sleep(gap);
    }
  }
  return false;
}

export async function waitUntil(page, fn, label, arg = null, timeout = 6000) {
  try {
    await page.waitForFunction(fn, arg, { timeout });
    return true;
  } catch {
    let status = "";
    try {
      status = await page.evaluate(() => document.querySelector("#status")?.textContent ?? "");
    } catch {
      /* 页面可能已经关了 */
    }
    console.log("WAIT TIMEOUT: " + label + (status ? "  status=" + status : ""));
    return false;
  }
}

export function createCheck(results) {
  return (name, ok, detail = "") => {
    results.push({ name, ok, detail });
    console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  " + detail : ""));
  };
}

/** 统一收尾：失败截图、关浏览器、打印汇总、按失败数退出。 */
export async function runScript(name, fn) {
  const results = [];
  const check = createCheck(results);
  let error = null;
  const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
  try {
    await fn({ browser, check, results });
  } catch (caught) {
    error = caught;
    results.push({ name: "脚本异常", ok: false, detail: String(caught?.stack ?? caught) });
  } finally {
    if (results.some((r) => !r.ok) && currentPage) {
      const dir = join("test-results", name);
      mkdirSync(dir, { recursive: true });
      const file = join(dir, "failure.png");
      try {
        await currentPage.screenshot({ path: file });
        console.log("失败截图：" + file);
      } catch {
        /* 页面已经关掉就跳过 */
      }
    }
    await browser.close();
    currentPage = null;
  }

  const failed = results.filter((r) => !r.ok);
  console.log("\n" + (failed.length === 0 ? "ALL PASS" : failed.length + " FAILED"));
  if (error) console.error(error);
  process.exit(failed.length === 0 ? 0 : 1);
}
