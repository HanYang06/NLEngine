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
    const tabsState = await page.evaluate(() => {
      const tabsCell = [...document.querySelectorAll(".gallery-cell")].find(
        (cell) => cell.querySelector(".gallery-name")?.textContent === "tabs",
      );
      const tablist = tabsCell?.querySelector('[role="tablist"]');
      const allTabs = [...document.querySelectorAll('[role="tab"]')];
      return {
        role: tablist?.getAttribute("role") ?? "",
        tabs: tablist?.querySelectorAll('[role="tab"]').length ?? 0,
        orphanTabs: allTabs.filter((tab) => !tab.closest('[role="tablist"]')).length,
      };
    });
    check(
      "tabs 是带有 tab 子项的 tablist，没有孤儿 tab",
      tabsState.role === "tablist" && tabsState.tabs === 2 && tabsState.orphanTabs === 0,
      JSON.stringify(tabsState),
    );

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
    const visuals = await page.evaluate(() => {
      const q = (kind) => document.querySelector(`[data-kind="${kind}"]`);
      const style = (el, props) =>
        Object.fromEntries(props.map((prop) => [prop, getComputedStyle(el)[prop]]));
      return {
        card: style(q("card"), [
          "display",
          "borderTopWidth",
          "borderTopLeftRadius",
          "paddingTop",
          "paddingLeft",
          "backgroundColor",
        ]),
        item: style(q("item"), ["display", "justifyContent", "gap", "paddingTop", "paddingLeft"]),
        panel: style(q("panel"), [
          "display",
          "flexDirection",
          "gap",
          "paddingTop",
          "borderTopWidth",
          "borderTopLeftRadius",
        ]),
        split: style(q("split"), ["display", "gap"]),
        table: {
          ...style(q("table"), ["display", "borderCollapse"]),
          caption: style(q("table").querySelector("caption"), ["textAlign", "fontWeight", "paddingBottom"]),
          th: style(q("table").querySelector("th"), [
            "textAlign",
            "borderBottomWidth",
            "paddingTop",
            "color",
          ]),
        },
        date: {
          ...style(q("date"), ["display", "flexDirection", "gap"]),
          input: style(q("date").querySelector("input"), [
            "borderTopWidth",
            "borderTopLeftRadius",
            "paddingTop",
          ]),
        },
        popover: {
          ...style(q("popover"), ["position"]),
          summary: style(q("popover").querySelector("summary"), ["cursor"]),
          panel: style(q("popover").querySelector(".nl-popover__panel"), [
            "position",
            "zIndex",
            "borderTopWidth",
            "borderTopLeftRadius",
          ]),
        },
        drawer: {
          ...style(q("drawer"), ["display", "position", "zIndex"]),
          panel: style(q("drawer").querySelector(".nl-drawer__panel"), [
            "display",
            "flexDirection",
            "borderInlineStartWidth",
          ]),
        },
        toast: style(q("toast"), ["display", "borderLeftWidth", "borderLeftColor", "borderTopLeftRadius"]),
        skeleton: {
          ...style(q("skeleton"), ["display", "flexDirection"]),
          line: style(q("skeleton").querySelector(".nl-skeleton__line"), [
            "display",
            "height",
            "borderRadius",
            "animationName",
          ]),
        },
      };
    });
    check(
      "视觉回归：card / item / panel / split 的边框、圆角、间距不变",
      JSON.stringify(visuals.card) ===
        JSON.stringify({
          display: "block",
          borderTopWidth: "1px",
          borderTopLeftRadius: "10px",
          paddingTop: "10px",
          paddingLeft: "12px",
          backgroundColor: "rgb(23, 25, 28)",
        }) &&
        JSON.stringify(visuals.item) ===
          JSON.stringify({
            display: "flex",
            justifyContent: "space-between",
            gap: "10px",
            paddingTop: "8px",
            paddingLeft: "10px",
          }) &&
        JSON.stringify(visuals.panel) ===
          JSON.stringify({
            display: "flex",
            flexDirection: "column",
            gap: "12px",
            paddingTop: "12px",
            borderTopWidth: "1px",
            borderTopLeftRadius: "10px",
          }) &&
        JSON.stringify(visuals.split) === JSON.stringify({ display: "flex", gap: "12px" }),
      JSON.stringify({ card: visuals.card, item: visuals.item, panel: visuals.panel, split: visuals.split }),
    );
    check(
      "视觉回归：table / date 的折叠边框、圆角与间距不变",
      JSON.stringify(visuals.table) ===
        JSON.stringify({
          display: "table",
          borderCollapse: "collapse",
          caption: { textAlign: "start", fontWeight: "600", paddingBottom: "6px" },
          th: {
            textAlign: "start",
            borderBottomWidth: "1px",
            paddingTop: "8px",
            color: "rgb(138, 143, 152)",
          },
        }) &&
        JSON.stringify(visuals.date) ===
          JSON.stringify({
            display: "flex",
            flexDirection: "column",
            gap: "4px",
            input: { borderTopWidth: "1px", borderTopLeftRadius: "8px", paddingTop: "8px" },
          }),
      JSON.stringify({ table: visuals.table, date: visuals.date }),
    );
    check(
      "视觉回归：popover / drawer / toast / skeleton 的定位、强调色与动画不变",
      JSON.stringify(visuals.popover) ===
        JSON.stringify({
          position: "relative",
          summary: { cursor: "pointer" },
          panel: { position: "absolute", zIndex: "20", borderTopWidth: "1px", borderTopLeftRadius: "10px" },
        }) &&
        JSON.stringify(visuals.drawer) ===
          JSON.stringify({
            display: "none",
            position: "fixed",
            zIndex: "55",
            panel: { display: "flex", flexDirection: "column", borderInlineStartWidth: "1px" },
          }) &&
        JSON.stringify(visuals.toast) ===
          JSON.stringify({
            display: "flex",
            borderLeftWidth: "3px",
            borderLeftColor: "rgb(34, 197, 94)",
            borderTopLeftRadius: "8px",
          }) &&
        JSON.stringify(visuals.skeleton) ===
          JSON.stringify({
            display: "flex",
            flexDirection: "column",
            line: {
              display: "block",
              height: "12px",
              borderRadius: "8px",
              animationName: "nl-skeleton-pulse",
            },
          }),
      JSON.stringify({
        popover: visuals.popover,
        drawer: visuals.drawer,
        toast: visuals.toast,
        skeleton: visuals.skeleton,
      }),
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
