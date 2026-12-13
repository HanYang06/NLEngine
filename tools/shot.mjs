import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";

import { findBrowser } from "./browser.mjs";
const BROWSER = findBrowser();

const target = process.argv[2] ?? "apps/gallery/";
const out = process.argv[3] ?? "apps/gallery/shot.png";
const PORT = 5198;
const server = spawn(process.execPath, ["tools/serve.mjs"], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: "ignore",
});

const browser = await chromium.launch({ executablePath: BROWSER, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  for (let i = 0; i < 40; i++) {
    try {
      await page.goto("http://127.0.0.1:" + PORT + "/" + target, { waitUntil: "load" });
      break;
    } catch {
      await sleep(150);
    }
  }
  await page.waitForSelector("#app > *", { timeout: 5000 });
  await sleep(400);
  const count = await page.evaluate(() => document.querySelectorAll("#app [data-nl-id]").length);
  await page.screenshot({ path: out });
  console.log("节点元素 " + count + " 个；报错 " + (errors.length ? errors.join(" | ") : "无"));
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
