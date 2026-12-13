import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";

import { findBrowser } from "./browser.mjs";
const BROWSER = findBrowser();

const PORT = 5184;
const BASE = "http://127.0.0.1:" + PORT + "/apps/notes/";
const server = spawn(process.execPath, ["tools/serve.mjs"], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: "ignore",
});

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  " + detail : ""));
};

/** 等页面里的条件成立，不猜时间 */
const waitUntil = async (page, fn, label, arg = null, timeout = 6000) => {
  try {
    await page.waitForFunction(fn, arg, { timeout });
    return true;
  } catch {
    const text = await page.evaluate(() => document.querySelector("#status")?.textContent ?? "");
    console.log("WAIT TIMEOUT: " + label + "  status=" + text);
    return false;
  }
};

const browser = await chromium.launch({ executablePath: BROWSER, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });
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
  await waitUntil(page, () => document.querySelectorAll(".nl-item").length === 3, "收件箱条目");

  check("页面加载无报错", errors.length === 0, errors.join(" | "));
  check(
    "首屏路由渲染收件箱",
    (await page.locator(".nl-item").count()) === 3,
    "items=" + (await page.locator(".nl-item").count()),
  );

  const marked = await page.evaluate(() => {
    const first = document.querySelector(".nl-item");
    window.__firstItem = first;
    return Boolean(first);
  });
  check("列表条目已渲染", marked);

  await page.getByRole("button", { name: "设置" }).click();
  await waitUntil(
    page,
    () =>
      document.querySelectorAll(".nl-item").length === 0 &&
      document.querySelector('.nl-text[data-variant="title"]')?.textContent?.trim() === "设置",
    "切到设置页",
  );
  const parked = await page.locator(".nl-item").count();
  const settingsTitle = await page.evaluate(
    () => document.querySelector('.nl-text[data-variant="title"]')?.textContent?.trim() ?? "",
  );
  check(
    "换页：旧页收起来，新页上屏",
    parked === 0 && settingsTitle === "设置",
    "items=" + parked + " title=" + settingsTitle,
  );

  await page.getByRole("button", { name: "收件箱" }).click();
  await waitUntil(page, () => document.querySelectorAll(".nl-item").length === 3, "切回收件箱");
  const reused = await page.evaluate(() => window.__firstItem === document.querySelector(".nl-item"));
  check("换回来还是同一批元素", reused);
  check("收件箱条目恢复", (await page.locator(".nl-item").count()) === 3);

  await page.getByRole("button", { name: "+ 新增一条" }).click();
  await waitUntil(page, () => document.querySelectorAll(".nl-item").length === 4, "加一条");
  check("数据加一条只影响列表", (await page.locator(".nl-item").count()) === 4);

  await page.getByRole("button", { name: "设置" }).click();
  await waitUntil(
    page,
    () => document.querySelector('.nl-text[data-variant="title"]')?.textContent?.trim() === "设置",
    "再进设置页",
  );
  await page.fill(".nl-input", "阿花");
  await waitUntil(
    page,
    () => [...document.querySelectorAll(".nl-text")].some((el) => el.textContent === "阿花"),
    "输入绑定更新",
  );
  const bound = await page.evaluate(() =>
    [...document.querySelectorAll(".nl-text")].map((el) => el.textContent).includes("阿花"),
  );
  check("输入通过 data 更新到绑定节点", bound);
  await page.screenshot({ path: "apps/notes/shot.png" });

  check("全程无 JS 报错", errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
  server.kill();
}

const failed = results.filter((r) => !r.ok);
console.log("\n" + (failed.length === 0 ? "ALL PASS" : failed.length + " FAILED"));
process.exit(failed.length === 0 ? 0 : 1);
