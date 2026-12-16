import { gotoRetry, openPage, runScript, withServer } from "./e2e.mjs";

await runScript("responsive", async ({ browser, check }) => {
  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1180, height: 800 });
    await gotoRetry(page, base + "/apps/responsive/");
    await page.waitForSelector(".nl-app", { timeout: 8000 });

    const waitBp = (bp) =>
      page.waitForFunction((want) => document.querySelector("#status")?.dataset.bp === want, bp, {
        timeout: 6000,
      });
    const columns = () =>
      page.evaluate(() => {
        const el = document.querySelector(".resp-grid");
        return getComputedStyle(el).gridTemplateColumns.split(" ").length;
      });
    const probeColor = () =>
      page.evaluate(() => getComputedStyle(document.querySelector(".resp-probe")).color);

    await waitBp("lg");
    const asideBasis = await page.evaluate(
      () => getComputedStyle(document.querySelector(".nl-page__aside")).flexBasis,
    );
    check("lg：侧栏仍是 240px", asideBasis === "240px", asideBasis);

    const lgCols = await columns();
    check("lg：auto-fill 网格至少 3 列", lgCols >= 3, "cols=" + lgCols);
    const lgGap = await page.evaluate(() => getComputedStyle(document.querySelector(".resp-grid")).gap);
    check("lg：大屏网格间距走 1024 断点", lgGap === "12px", lgGap);
    check("lg：容器查询未触发", (await probeColor()) === "rgb(46, 160, 90)", await probeColor());

    const box = await page.evaluate(() => {
      const s = getComputedStyle(document.querySelector(".resp-box"));
      return {
        padding: s.paddingTop,
        gap: s.rowGap,
        minHeight: s.minHeight,
        maxWidth: s.maxWidth,
        grow: s.flexGrow,
      };
    });
    check(
      "盒模型：slot 落到计算样式",
      box.padding === "16px" &&
        box.gap === "10px" &&
        box.minHeight === "72px" &&
        box.maxWidth === "320px" &&
        box.grow === "1",
      JSON.stringify(box),
    );
    const rtl = await page.evaluate(() => {
      const row = document.querySelector(".resp-rtl");
      const boxes = row ? [...row.querySelectorAll(".resp-rtl-box")] : [];
      const first = boxes[0]?.getBoundingClientRect();
      const second = boxes[1]?.getBoundingClientRect();
      return row && first && second && boxes[0]
        ? {
            dir: row.getAttribute("dir"),
            direction: getComputedStyle(row).direction,
            inherited: getComputedStyle(boxes[0]).direction,
            firstLeft: first.left,
            secondLeft: second.left,
          }
        : null;
    });
    check(
      "RTL：dir 落成属性、方向继承，首个 flex 项排到右侧",
      rtl !== null &&
        rtl.dir === "rtl" &&
        rtl.direction === "rtl" &&
        rtl.inherited === "rtl" &&
        rtl.firstLeft > rtl.secondLeft,
      JSON.stringify(rtl),
    );
    await page.screenshot({ path: "apps/responsive/shot-wide.png" });

    await page.setViewportSize({ width: 900, height: 800 });
    await waitBp("md");
    const mdCols = await columns();
    check("md：断点与网格列数同时变", mdCols < lgCols, lgCols + " -> " + mdCols);

    await page.setViewportSize({ width: 390, height: 800 });
    await waitBp("sm");
    const bodyDir = await page.evaluate(
      () => getComputedStyle(document.querySelector(".nl-page__body")).flexDirection,
    );
    check("sm：页面骨架改上下堆叠", bodyDir === "column", bodyDir);
    const smCols = await columns();
    check("sm：网格收成 1 列", smCols === 1, "cols=" + smCols);
    const smProbe = await probeColor();
    check("sm：容器查询按自身宽度变色", smProbe === "rgb(200, 60, 60)", smProbe);
    const noOverlap = await page.evaluate(() => {
      const main = document.querySelector(".nl-page__main").getBoundingClientRect();
      const aside = document.querySelector(".nl-page__aside").getBoundingClientRect();
      return aside.top >= main.bottom - 0.5;
    });
    check("sm：导航条不与主区重叠", noOverlap);
    await page.screenshot({ path: "apps/responsive/shot-phone.png" });
    check("全程无 JS 报错", errors.length === 0, errors.join(" | "));
  });
});
