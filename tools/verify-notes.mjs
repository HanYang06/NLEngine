import { gotoRetry, openPage, runScript, waitUntil, withServer } from "./e2e.mjs";

await runScript("notes", async ({ browser, check }) => {
  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1100, height: 720 });
    await gotoRetry(page, base + "/apps/notes/");
    await page.waitForSelector(".nl-app", { timeout: 8000 });
    await waitUntil(page, () => document.querySelectorAll(".nl-item").length === 3, "收件箱条目");

    check("页面加载无报错", errors.length === 0, errors.join(" | "));
    check(
      "首屏路由渲染收件箱",
      (await page.locator(".nl-item").count()) === 3,
      "items=" + (await page.locator(".nl-item").count()),
    );

    const marked = await page.evaluate(() => {
      const first = document.querySelector(".nl-item");
      window.__firstItem = first;
      return Boolean(first);
    });
    check("列表条目已渲染", marked);
    const initialHead = await page.evaluate(() => ({
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? null,
    }));
    check(
      "首屏按路由设置 title 与 description",
      initialHead.title === "收件箱 · NL Notes" && initialHead.description === "查看收件箱里最近的想法。",
      JSON.stringify(initialHead),
    );
    const initialA11y = await page.evaluate(() => ({
      focus: document.activeElement?.tagName ?? "",
      live: document.querySelector("[data-nl-route-announcer]")?.textContent ?? null,
    }));
    check(
      "初始加载不抢焦点、不播报",
      initialA11y.focus === "BODY" && initialA11y.live === "",
      JSON.stringify(initialA11y),
    );
    const scrollStart = await page.evaluate(() => {
      document.body.style.minHeight = "2200px";
      window.scrollTo(0, 480);
      return {
        y: window.scrollY,
        height: document.documentElement.scrollHeight,
        viewport: window.innerHeight,
      };
    });
    check("测试前窗口可以滚到非顶部", scrollStart.y > 0, JSON.stringify(scrollStart));

    await page.getByRole("button", { name: "设置" }).click();
    await waitUntil(
      page,
      () =>
        document.querySelectorAll(".nl-item").length === 0 &&
        document.querySelector('.nl-text[data-variant="title"]')?.textContent?.trim() === "设置",
      "切到设置页",
    );
    const parked = await page.locator(".nl-item").count();
    const settingsTitle = await page.evaluate(
      () => document.querySelector('.nl-text[data-variant="title"]')?.textContent?.trim() ?? "",
    );
    check(
      "换页：旧页收起来，新页上屏",
      parked === 0 && settingsTitle === "设置",
      "items=" + parked + " title=" + settingsTitle,
    );
    const settingsHash = await page.evaluate(() => window.location.hash);
    check("go 把设置页写进 hash URL", settingsHash === "#/settings", settingsHash);
    const afterNavA11y = await page.evaluate(() => ({
      scrollY: window.scrollY,
      focusText: document.activeElement?.textContent?.trim() ?? "",
      focusRole: document.activeElement?.getAttribute("role") ?? null,
      live: document.querySelector("[data-nl-route-announcer]")?.textContent ?? null,
      liveMode: document.querySelector("[data-nl-route-announcer]")?.getAttribute("aria-live") ?? null,
    }));
    check(
      "切页后窗口回顶，焦点落到新页标题，aria-live 播报新标题",
      afterNavA11y.scrollY === 0 &&
        afterNavA11y.focusRole === "heading" &&
        afterNavA11y.focusText === "设置" &&
        afterNavA11y.live === "设置 · NL Notes" &&
        afterNavA11y.liveMode === "polite",
      JSON.stringify(afterNavA11y),
    );
    await page.evaluate(() => {
      document.body.style.minHeight = "";
      window.scrollTo(0, 0);
    });
    const settingsHead = await page.evaluate(() => ({
      title: document.title,
      description: document.querySelector('meta[name="description"]')?.getAttribute("content") ?? null,
    }));
    check(
      "切设置页同步 title 与 description",
      settingsHead.title === "设置 · NL Notes" && settingsHead.description === "修改设置中的名字。",
      JSON.stringify(settingsHead),
    );

    await page.goBack();
    await waitUntil(page, () => document.querySelectorAll(".nl-item").length === 3, "浏览器 Back 回到收件箱");
    check(
      "浏览器 Back 驱动路由回到收件箱",
      (await page.evaluate(() => window.location.hash)) !== "#/settings" &&
        (await page.locator(".nl-item").count()) === 3,
      await page.evaluate(() => window.location.hash),
    );
    check("Back 后文档头回到收件箱", (await page.evaluate(() => document.title)) === "收件箱 · NL Notes");
    const backA11y = await page.evaluate(() => ({
      focusText: document.activeElement?.textContent?.trim() ?? "",
      live: document.querySelector("[data-nl-route-announcer]")?.textContent ?? null,
    }));
    check(
      "Back 后焦点和播报回到收件箱标题",
      backA11y.focusText === "收件箱" && backA11y.live === "收件箱 · NL Notes",
      JSON.stringify(backA11y),
    );

    await page.goForward();
    await waitUntil(
      page,
      () => document.querySelector('.nl-text[data-variant="title"]')?.textContent?.trim() === "设置",
      "浏览器 Forward 回到设置页",
    );
    check(
      "浏览器 Forward 驱动路由回到设置页",
      (await page.evaluate(() => window.location.hash)) === "#/settings",
    );
    check("Forward 后文档头回到设置页", (await page.evaluate(() => document.title)) === "设置 · NL Notes");
    const forwardA11y = await page.evaluate(() => ({
      focusText: document.activeElement?.textContent?.trim() ?? "",
      live: document.querySelector("[data-nl-route-announcer]")?.textContent ?? null,
    }));
    check(
      "Forward 后焦点和播报回到设置标题",
      forwardA11y.focusText === "设置" && forwardA11y.live === "设置 · NL Notes",
      JSON.stringify(forwardA11y),
    );

    await page.getByRole("button", { name: "收件箱" }).click();
    await waitUntil(page, () => document.querySelectorAll(".nl-item").length === 3, "切回收件箱");
    const reused = await page.evaluate(() => window.__firstItem === document.querySelector(".nl-item"));
    check("换回来还是同一批元素", reused);
    check("收件箱条目恢复", (await page.locator(".nl-item").count()) === 3);

    await page.getByRole("button", { name: "+ 新增一条" }).click();
    await waitUntil(page, () => document.querySelectorAll(".nl-item").length === 4, "加一条");
    check("数据加一条只影响列表", (await page.locator(".nl-item").count()) === 4);

    await page.getByRole("button", { name: "设置" }).click();
    await waitUntil(
      page,
      () => document.querySelector('.nl-text[data-variant="title"]')?.textContent?.trim() === "设置",
      "再进设置页",
    );
    await page.fill(".nl-input", "阿花");
    await waitUntil(
      page,
      () => [...document.querySelectorAll(".nl-text")].some((el) => el.textContent === "阿花"),
      "输入绑定更新",
    );
    const bound = await page.evaluate(() =>
      [...document.querySelectorAll(".nl-text")].map((el) => el.textContent).includes("阿花"),
    );
    check("输入通过 data 更新到绑定节点", bound);
    await page.screenshot({ path: "apps/notes/shot.png" });

    check("刷新前无 JS 报错", errors.length === 0, errors.join(" | "));
    await page.reload({ waitUntil: "load" });
    await page.waitForSelector(".nl-app", { timeout: 8000 });
    await waitUntil(
      page,
      () => document.querySelector('.nl-text[data-variant="title"]')?.textContent?.trim() === "设置",
      "刷新后恢复设置页",
    );
    check(
      "刷新后 URL 和页面都回到设置页",
      (await page.evaluate(() => window.location.hash)) === "#/settings" &&
        (await page.locator(".nl-text").filter({ hasText: "设置" }).count()) > 0,
    );
    const reloadTitle = await page.evaluate(() => document.title);
    check("刷新后路由 title 仍同步", reloadTitle === "设置 · NL Notes", reloadTitle);
    check("全程无 JS 报错", errors.length === 0, errors.join(" | "));
  });
});
