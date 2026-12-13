import { gotoRetry, openPage, runScript, waitUntil, withServer } from "./e2e.mjs";

await runScript("theme", async ({ browser, check }) => {
  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1000, height: 700 });
    await gotoRetry(page, base + "/apps/demo/");
    await page.waitForSelector(".nl-app", { timeout: 5000 });
    await waitUntil(
      page,
      () =>
        Boolean(document.documentElement.getAttribute("data-nl-theme")) &&
        document.querySelectorAll("link#nl-theme").length === 1,
      "初始主题就位",
    );

    const read = () =>
      page.evaluate(() => ({
        theme: document.documentElement.getAttribute("data-nl-theme"),
        bg: window.getComputedStyle(document.body).backgroundColor,
        links: document.querySelectorAll("link#nl-theme").length,
        pending: document.querySelectorAll("link#nl-theme-next").length,
      }));

    const dark = await read();
    check("初始主题是 dark", dark.theme === "dark", JSON.stringify(dark));
    check("初始只有一个生效主题 link", dark.links === 1 && dark.pending === 0, JSON.stringify(dark));

    await page.getByRole("button", { name: "浅色" }).click();
    await page.waitForFunction(
      () => document.documentElement.getAttribute("data-nl-theme") === "light",
      null,
      {
        timeout: 5000,
      },
    );
    await waitUntil(
      page,
      () =>
        document.querySelector("link#nl-theme")?.getAttribute("href")?.includes("light") === true &&
        document.querySelectorAll("link#nl-theme-next").length === 0,
      "light 样式表就位",
    );
    const light = await read();
    check("切换后主题是 light", light.theme === "light", JSON.stringify(light));
    check("主题背景确实变了", light.bg !== dark.bg, dark.bg + " -> " + light.bg);
    check("切换后仍只有一个生效主题 link", light.links === 1 && light.pending === 0, JSON.stringify(light));

    await page.reload({ waitUntil: "load" });
    await page.waitForSelector(".nl-app", { timeout: 5000 });
    await waitUntil(
      page,
      () => Boolean(document.documentElement.getAttribute("data-nl-theme")),
      "刷新后主题就位",
    );
    const persisted = await read();
    check("刷新后保持 light", persisted.theme === "light", JSON.stringify(persisted));

    await page.getByRole("button", { name: "深色" }).click();
    await page.waitForFunction(
      () => document.documentElement.getAttribute("data-nl-theme") === "dark",
      null,
      {
        timeout: 5000,
      },
    );
    await waitUntil(
      page,
      () => document.querySelector("link#nl-theme")?.getAttribute("href")?.includes("dark") === true,
      "dark 样式表就位",
    );
    const back = await read();
    check("切回 dark", back.theme === "dark", JSON.stringify(back));
    check("全程无 JS 报错", errors.length === 0, errors.join(" | "));

    await page.screenshot({ path: "apps/demo/shot-theme.png" });
  });
});
