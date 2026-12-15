import { devices, chromium, webkit } from "playwright-core";
import { engineExecutable, gotoRetry, waitUntil, withServer } from "./e2e.mjs";

/** 设备描述符模拟，不是物理真机；用于覆盖移动端媒体查询与基础触控/字号基线。 */
const profiles = [
  { label: "iPhone 13（WebKit 模拟）", type: webkit, descriptor: devices["iPhone 13"] },
  { label: "Pixel 5（Chromium 模拟）", type: chromium, descriptor: devices["Pixel 5"] },
];

let failures = 0;
function check(label, ok, detail = "") {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + label + (detail ? "  " + detail : ""));
}

await withServer("tools/serve.mjs", async ({ base }) => {
  for (const { label, type, descriptor } of profiles) {
    const browser = await type.launch({
      executablePath: engineExecutable(type === webkit ? "webkit" : "chromium"),
      headless: true,
    });
    try {
      const context = await browser.newContext({ ...descriptor });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

      await gotoRetry(page, base + "/apps/responsive/");
      await waitUntil(
        page,
        () => document.querySelector("#status")?.dataset.bp === "sm",
        label + " responsive sm",
      );
      const layout = await page.evaluate(() => ({
        coarse: window.matchMedia("(pointer: coarse)").matches,
        bodyDir: getComputedStyle(document.querySelector(".nl-page__body")).flexDirection,
        gridCols: getComputedStyle(document.querySelector(".resp-grid")).gridTemplateColumns.split(" ")
          .length,
        width: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      check(
        label + "：coarse pointer + 手机断点上下堆叠 + 单列网格",
        layout.coarse && layout.bodyDir === "column" && layout.gridCols === 1,
        JSON.stringify(layout),
      );
      check(
        label + "：responsive 页面无横向溢出",
        layout.scrollWidth <= layout.width + 1,
        JSON.stringify(layout),
      );

      await gotoRetry(page, base + "/apps/demo/");
      await waitUntil(
        page,
        () => (document.querySelector("#status")?.textContent ?? "").startsWith("v"),
        label + " demo ready",
      );
      const touch = await page.evaluate(() => {
        const cs = (selector) => getComputedStyle(document.querySelector(selector));
        const buttons = [...document.querySelectorAll(".nl-button")].filter(
          (el) => el.getClientRects().length > 0,
        );
        const heights = buttons.map((el) => el.getBoundingClientRect().height);
        return {
          coarse: window.matchMedia("(pointer: coarse)").matches,
          inputFont: cs(".nl-input").fontSize,
          inputMinHeight: cs(".nl-input").minHeight,
          minButtonHeight: heights.length ? Math.min(...heights) : 0,
          buttonCount: heights.length,
        };
      });
      check(
        label + "：coarse 输入字号 16px，按钮与输入最小触摸高度 44px",
        touch.coarse &&
          touch.inputFont === "16px" &&
          touch.inputMinHeight === "44px" &&
          touch.buttonCount > 0 &&
          touch.minButtonHeight >= 44,
        JSON.stringify(touch),
      );
      check(label + "：无 JS 报错", errors.length === 0, errors.join(" | "));
      await context.close();
    } finally {
      await browser.close();
    }
  }
});

console.log("\n" + (failures === 0 ? "ALL PASS" : failures + " FAILED"));
process.exit(failures === 0 ? 0 : 1);
