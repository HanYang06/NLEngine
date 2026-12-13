import { existsSync } from "node:fs";

/**
 * 五套端到端脚本共用的浏览器定位。
 * 顺序：NL_BROWSER → 各平台常见安装路径。playwright-core 驱动本机浏览器，不下载。
 */
const CANDIDATES = [
  process.env.NL_BROWSER,
  // Windows
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  // macOS
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  // Linux
  "/usr/bin/microsoft-edge",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

export function findBrowser() {
  const hit = CANDIDATES.find((path) => existsSync(path));
  if (!hit) {
    console.error(
      "找不到浏览器：设置 NL_BROWSER 指向 msedge / chrome / chromium，或先安装一个（playwright-core 不下载浏览器）",
    );
    process.exit(2);
  }
  return hit;
}
