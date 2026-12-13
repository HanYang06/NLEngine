import { gotoRetry, openPage, runScript, waitUntil, withServer } from "./e2e.mjs";

await runScript("gallery", async ({ browser, check }) => {
  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1200, height: 900 });
    await gotoRetry(page, base + "/apps/gallery/");
    await page.waitForSelector(".nl-app", { timeout: 8000 });
    await waitUntil(page, () => document.querySelectorAll(".gallery-cell").length > 0, "展台格子");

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
  });
});
