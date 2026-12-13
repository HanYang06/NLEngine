import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";

import { findBrowser } from "./browser.mjs";
const BROWSER = findBrowser();

const PORT = 5196;
const server = spawn(process.execPath, ["tools/serve.mjs"], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: "ignore",
});

const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  " + detail : ""));
};

/** 等页面里的条件成立，不猜 CSS 加载耗时 */
const waitUntil = async (page, fn, label) => {
  try {
    await page.waitForFunction(fn, null, { timeout: 6000 });
    return true;
  } catch {
    console.log("WAIT TIMEOUT: " + label);
    return false;
  }
};

const browser = await chromium.launch({ executablePath: BROWSER, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  const goto = async () => {
    for (let i = 0; i < 40; i++) {
      try {
        await page.goto("http://127.0.0.1:" + PORT + "/apps/demo/", { waitUntil: "load" });
        return;
      } catch {
        await sleep(150);
      }
    }
  };

  await goto();
  await page.waitForSelector(".nl-app", { timeout: 5000 });
  await waitUntil(
    page,
    () =>
      Boolean(document.documentElement.getAttribute("data-nl-theme")) &&
      document.querySelectorAll("link#nl-theme").length === 1,
    "初始主题就位",
  );

  const read = () =>
    page.evaluate(() => ({
      theme: document.documentElement.getAttribute("data-nl-theme"),
      bg: window.getComputedStyle(document.body).backgroundColor,
      links: document.querySelectorAll("link#nl-theme").length,
      pending: document.querySelectorAll("link#nl-theme-next").length,
    }));

  const dark = await read();
  check("初始主题是 dark", dark.theme === "dark", JSON.stringify(dark));
  check("初始只有一个生效主题 link", dark.links === 1 && dark.pending === 0, JSON.stringify(dark));

  await page.getByRole("button", { name: "浅色" }).click();
  await page.waitForFunction(() => document.documentElement.getAttribute("data-nl-theme") === "light", null, {
    timeout: 5000,
  });
  await waitUntil(
    page,
    () =>
      document.querySelector("link#nl-theme")?.getAttribute("href")?.includes("light") === true &&
      document.querySelectorAll("link#nl-theme-next").length === 0,
    "light 样式表就位",
  );
  const light = await read();
  check("切换后主题是 light", light.theme === "light", JSON.stringify(light));
  check("主题背景确实变了", light.bg !== dark.bg, dark.bg + " -> " + light.bg);
  check("切换后仍只有一个生效主题 link", light.links === 1 && light.pending === 0, JSON.stringify(light));

  await page.reload({ waitUntil: "load" });
  await page.waitForSelector(".nl-app", { timeout: 5000 });
  await waitUntil(
    page,
    () => Boolean(document.documentElement.getAttribute("data-nl-theme")),
    "刷新后主题就位",
  );
  const persisted = await read();
  check("刷新后保持 light", persisted.theme === "light", JSON.stringify(persisted));

  await page.getByRole("button", { name: "深色" }).click();
  await page.waitForFunction(() => document.documentElement.getAttribute("data-nl-theme") === "dark", null, {
    timeout: 5000,
  });
  await waitUntil(
    page,
    () => document.querySelector("link#nl-theme")?.getAttribute("href")?.includes("dark") === true,
    "dark 样式表就位",
  );
  const back = await read();
  check("切回 dark", back.theme === "dark", JSON.stringify(back));
  check("全程无 JS 报错", errors.length === 0, errors.join(" | "));

  await page.screenshot({ path: "apps/demo/shot-theme.png" });
} finally {
  await browser.close();
  server.kill();
}

const failed = results.filter((x) => !x).length;
console.log("\n" + (failed === 0 ? "ALL PASS" : failed + " FAILED"));
process.exit(failed === 0 ? 0 : 1);
