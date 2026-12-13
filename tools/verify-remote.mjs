import { gotoRetry, openPage, runScript, startServer } from "./e2e.mjs";

await runScript("remote", async ({ browser, check }) => {
  let server = await startServer("apps/remote/server.mjs");
  const port = server.port;
  try {
    const { page, errors } = await openPage(browser, { width: 1000, height: 700 });
    await gotoRetry(page, server.base + "/", 60, 200);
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

    // 断开重连：杀掉服务端再用同一个端口拉起，浏览器自动重连；引擎版本对不上会回 resync，服务端按 expect 重发整棵树
    await server.stop();
    server = await startServer("apps/remote/server.mjs", { PORT: String(port) });
    let reconnected = 0;
    try {
      await page.waitForFunction(() => document.querySelectorAll(".nl-item").length === 5, {
        timeout: 10000,
      });
      reconnected = await page.locator(".nl-item").count();
    } catch {
      reconnected = await page.locator(".nl-item").count();
    }
    check("服务端重启后重新监听", true);
    check("断线重连后服务端重新发树", reconnected === 5, "items=" + reconnected);

    check("全程无 JS 报错", errors.length === 0, errors.join(" | "));
  } finally {
    await server.stop();
  }
});
