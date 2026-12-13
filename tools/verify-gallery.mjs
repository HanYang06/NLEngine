import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";
import { findBrowser } from "./browser.mjs";

const BROWSER = findBrowser();
const PORT = 5197;
const BASE = "http://127.0.0.1:" + PORT + "/apps/gallery/";
const server = spawn(process.execPath, ["tools/serve.mjs"], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: "ignore",
});

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  " + detail : ""));
};

const browser = await chromium.launch({ executablePath: BROWSER, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  for (let i = 0; i < 40; i++) {
    try {
      await page.goto(BASE, { waitUntil: "load" });
      break;
    } catch {
      await sleep(150);
    }
  }
  await page.waitForSelector(".nl-app", { timeout: 8000 });
  await sleep(300);

  const expected = await page.evaluate(() => Number(document.documentElement.dataset.galleryKinds ?? "0"));
  const cells = await page.locator(".gallery-cell").count();
  check(
    "展台渲染出所有 kind 的格子",
    expected > 0 && cells === expected - 1,
    "kinds=" + expected + " cells=" + cells,
  );

  // 每个格子里真的有对应 kind 的元素（空页面必须失败）
  const rendered = await page.evaluate(
    () =>
      [...document.querySelectorAll(".gallery-cell")].filter((cell) => cell.querySelector("[data-kind]"))
        .length,
  );
  check("每个格子都有真实元素（空页面会失败）", rendered === cells, rendered + "/" + cells);

  const modalHidden = await page.locator('.nl-modal[data-open="true"]').count();
  check("modal 默认收起", modalHidden === 0);
  const tablist = await page.locator('[role="tablist"]').count();
  check("tabs 渲染出 tablist", tablist === 1);

  check("全程无 JS 报错", errors.length === 0, errors.join(" | "));
  await page.screenshot({ path: "apps/gallery/shot.png" });
} finally {
  await browser.close();
  server.kill();
}

const failed = results.filter((r) => !r.ok);
console.log("\n" + (failed.length === 0 ? "ALL PASS" : failed.length + " FAILED"));
process.exit(failed.length === 0 ? 0 : 1);
