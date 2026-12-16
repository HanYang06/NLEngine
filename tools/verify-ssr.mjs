import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { gotoRetry, openPage, runScript, waitUntil, withServer } from "./e2e.mjs";

await runScript("ssr", async ({ browser, check }) => {
  execFileSync(process.execPath, ["apps/ssr/build.mjs"], { encoding: "utf8" });
  const file = "apps/ssr/dist/index.html";
  const html = readFileSync(file, "utf8");
  const serverNodes = (html.match(/data-nl-id=/g) ?? []).length;
  check(
    "ssr:build 产出带 title / description 的静态 HTML",
    html.includes("<title>") &&
      html.includes('<meta name="description"') &&
      html.includes("先让 HTML 有正文，再让脚本接管。") &&
      html.includes("SDK 造出一份 TreeDocument") &&
      serverNodes > 5,
    "nodes=" + serverNodes,
  );

  await withServer("tools/serve.mjs", async ({ base }) => {
    const context = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 1100, height: 800 },
    });
    const page = await context.newPage();
    await gotoRetry(page, base + "/" + file);
    const bodyText = await page.locator("#app").innerText();
    const heading = await page.getByRole("heading", { level: 1 }).textContent();
    const nodes = await page.locator("#app [data-nl-id]").count();
    const title = await page.title();
    const description = await page.locator('meta[name="description"]').getAttribute("content");
    check(
      "禁用 JavaScript 时正文仍可读：标题、段落、表格与卡片都在 DOM 里",
      heading?.trim() === "先让 HTML 有正文，再让脚本接管。" &&
        bodyText.includes("服务端只是换了一个 Host") &&
        bodyText.includes("SDK 造出一份 TreeDocument") &&
        bodyText.includes("脚本到达后走普通 install"),
      heading ?? "",
    );
    check(
      "禁用 JavaScript 时服务端 DOM 完整，head 元数据有效",
      nodes === serverNodes &&
        title.includes("NLFramework SSR") &&
        description?.includes("SSR 首屏示例") === true,
      JSON.stringify({ nodes, serverNodes, title, description }),
    );
    await context.close();

    const { page: live, errors } = await openPage(browser, { width: 1100, height: 800 });
    await live.addInitScript(() => {
      window.__ssrFirstNode = null;
      new window.MutationObserver(() => {
        if (!window.__ssrFirstNode) window.__ssrFirstNode = document.querySelector("[data-nl-id]");
      }).observe(document, { childList: true, subtree: true });
    });
    await gotoRetry(live, base + "/" + file);
    const booted = await waitUntil(live, () => window.__ssrBooted === true, "SSR 客户端 install");
    const after = await live.evaluate(() => ({
      nodes: document.querySelectorAll("#app [data-nl-id]").length,
      text: document.getElementById("app").innerText,
      captured: window.__ssrFirstNode !== null,
      firstReplaced:
        window.__ssrFirstNode !== null && window.__ssrFirstNode !== document.querySelector("[data-nl-id]"),
      firstDetached: window.__ssrFirstNode !== null && !window.__ssrFirstNode.isConnected,
    }));
    check(
      "脚本到达后 client 用普通 install 重建，不认领服务端 DOM（非 hydration）",
      booted && after.captured && after.firstReplaced && after.firstDetached,
      JSON.stringify({
        booted,
        captured: after.captured,
        firstReplaced: after.firstReplaced,
        firstDetached: after.firstDetached,
      }),
    );
    check(
      "普通 install 之后正文与 data-nl-id 数量保持",
      after.nodes === serverNodes &&
        after.text.includes("先让 HTML 有正文，再让脚本接管。") &&
        after.text.includes("服务端只是换了一个 Host"),
      JSON.stringify({ nodes: after.nodes, serverNodes }),
    );
    check("客户端接管全程无 JS 报错", errors.length === 0, errors.join(" | "));
  });
});
