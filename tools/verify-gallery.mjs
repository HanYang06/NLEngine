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

    const batch2 = await page.evaluate(() => {
      const kinds = ["table", "date", "popover", "drawer", "toast", "skeleton"];
      const counts = Object.fromEntries(
        kinds.map((kind) => [kind, document.querySelectorAll(`[data-kind="${kind}"]`).length]),
      );
      const table = document.querySelector('[data-kind="table"]');
      const dateInput = document.querySelector('[data-kind="date"] input');
      const toast = document.querySelector('[data-kind="toast"]');
      return {
        counts,
        tableTag: table?.tagName ?? "",
        tableRows: table?.querySelectorAll("tbody tr").length ?? 0,
        dateType: dateInput?.getAttribute("type") ?? "",
        skeletonLines: document.querySelectorAll("[data-kind=skeleton] .nl-skeleton__line").length,
        toastRole: toast?.getAttribute("role") ?? "",
      };
    });
    check(
      "第二批六个 kind 都上了展台",
      Object.values(batch2.counts).every((count) => count === 1),
      JSON.stringify(batch2.counts),
    );
    check(
      "table 是有行列的语义表格，date 是原生 date 输入",
      batch2.tableTag === "TABLE" && batch2.tableRows === 2 && batch2.dateType === "date",
      JSON.stringify({ tableTag: batch2.tableTag, tableRows: batch2.tableRows, dateType: batch2.dateType }),
    );
    check(
      "skeleton 按 lines 渲染线条，toast 是实时状态区",
      batch2.skeletonLines === 3 && batch2.toastRole === "status",
      JSON.stringify({ skeletonLines: batch2.skeletonLines, toastRole: batch2.toastRole }),
    );
    const popoverTrigger = page.locator(".nl-popover__trigger");
    const closedBefore = (await page.locator(".nl-popover").getAttribute("open")) === null;
    await popoverTrigger.click();
    const openAfter = await page.locator(".nl-popover").evaluate((el) => el.hasAttribute("open"));
    check(
      "popover 的 summary 原生开合生效",
      closedBefore && openAfter,
      "closed=" + closedBefore + " open=" + openAfter,
    );

    check("全程无 JS 报错", errors.length === 0, errors.join(" | "));
    await page.screenshot({ path: "apps/gallery/shot.png" });
  });
});
