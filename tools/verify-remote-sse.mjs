import { gotoRetry, openPage, runScript, startServer, waitUntil } from "./e2e.mjs";

await runScript("remote-sse", async ({ browser, check }) => {
  let server = await startServer("apps/remote-sse/server.mjs");
  const port = server.port;
  try {
    const { page, errors } = await openPage(browser, { width: 1000, height: 700 });
    await gotoRetry(page, server.base + "/", 60, 200);
    await page.waitForSelector(".nl-item", { timeout: 8000 });
    await page.waitForFunction(() => document.querySelectorAll(".nl-item").length === 5, null, {
      timeout: 6000,
    });
    const start = await page.locator(".nl-item").count();
    check("SSE 推来的树在浏览器里渲染出来（install）", start === 5, "items=" + start);

    const vpShown = await waitUntil(
      page,
      () => (document.body.textContent ?? "").includes("服务端收到视口 1000×700"),
      "SSE viewport",
      null,
      6000,
    );
    check("viewport 经 POST 回服务端并改树", vpShown);

    await page.setViewportSize({ width: 1000, height: 720 });
    const vpResized = await waitUntil(
      page,
      () => (document.body.textContent ?? "").includes("服务端收到视口 1000×720"),
      "SSE viewport resize",
      null,
      6000,
    );
    check("viewport resize 经 POST 回服务端并改树", vpResized);

    const list = page.locator(".nl-list").first();
    const metrics = await list.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    }));
    await list.evaluate((el) => {
      el.scrollTop = Math.min(30, el.scrollHeight - el.clientHeight);
      el.dispatchEvent(new Event("scroll"));
    });
    const geoShown = await waitUntil(
      page,
      () =>
        (document.body.textContent ?? "").includes("服务端收到几何 30@") &&
        window.__sseDebug?.geometryValue === "30@160",
      "SSE geometry",
      null,
      6000,
    );
    const geoValue = await page.evaluate(() => window.__sseDebug.geometryValue);
    check(
      "滚动节点 geometry 经 POST 回服务端，服务端再用 data 更新树",
      geoShown && metrics.scrollHeight > metrics.clientHeight,
      JSON.stringify({ geoValue, metrics }),
    );

    await page.getByRole("button", { name: "+ 加一条（服务端处理）" }).click();
    await page.waitForFunction(() => document.querySelectorAll(".nl-item").length === 6, null, {
      timeout: 6000,
    });
    const added = await page.locator(".nl-item").count();
    check("点击事件经 POST 回服务端，再通过 SSE 发 data 回来", added === 6, start + " -> " + added);

    await page.getByRole("button", { name: "清空" }).click();
    await page.waitForFunction(() => document.querySelectorAll(".nl-item").length === 0, null, {
      timeout: 6000,
    });
    check("服务端清空数据，浏览器跟着空", (await page.locator(".nl-item").count()) === 0);

    const beforeRestart = await page.evaluate(() => ({ ...window.__sseDebug }));
    const errorsBeforeOutage = errors.length;
    check("重连前无 JS 报错", errorsBeforeOutage === 0, errors.join(" | "));
    await server.stop();
    server = await startServer("apps/remote-sse/server.mjs", { PORT: String(port) });
    const reconnected = await waitUntil(
      page,
      () => (window.__sseDebug?.socketStarts ?? 0) >= 2 && document.querySelectorAll(".nl-item").length === 5,
      "SSE reconnect",
      null,
      12000,
    );
    const after = await page.evaluate(() => ({
      ...window.__sseDebug,
      count: document.querySelectorAll(".nl-item").length,
    }));
    check(
      "SSE 断开后自动重连并重新收到整棵树",
      reconnected && after.socketStarts >= 2 && after.count === 5,
      JSON.stringify({ before: beforeRestart, after }),
    );
    check(
      "重连后版本对不上触发 resync，reinstall 自愈",
      after.resyncs > beforeRestart.resyncs,
      JSON.stringify({ before: beforeRestart.resyncs, after: after.resyncs }),
    );
    const unexpected = errors.filter(
      (message) =>
        !/Failed to load resource: net::ERR_(CONNECTION_(RESET|REFUSED|CLOSED|ABORTED)|INCOMPLETE_CHUNKED_ENCODING)/.test(
          message,
        ),
    );
    check("重连期间只出现预期的网络重置，无脚本异常", unexpected.length === 0, unexpected.join(" | "));
  } finally {
    await server.stop();
  }
});
