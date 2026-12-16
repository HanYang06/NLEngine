import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { gotoRetry, openPage, runScript, waitUntil, withServer } from "./e2e.mjs";

await runScript("hydration", async ({ browser, check }) => {
  execFileSync(process.execPath, ["apps/hydration/build.mjs"], { encoding: "utf8" });
  const html = readFileSync("apps/hydration/dist/index.html", "utf8");
  const serverNodes = (html.match(/data-nl-id=/g) ?? []).length;
  check(
    "SSR HTML 带正文与 input/checkbox 初值",
    serverNodes > 3 &&
      html.includes("先有 HTML，再接管它。") &&
      html.includes('value="初始值"') &&
      html.includes("checked") &&
      html.includes("记住这个选择"),
    "nodes=" + serverNodes,
  );

  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1000, height: 700 });
    let releaseRoute;
    const gate = new Promise((resolve) => {
      releaseRoute = resolve;
    });
    await page.route("**/apps/hydration/client.js", async (route) => {
      await gate;
      await route.continue();
    });
    const navigation = page.goto(base + "/apps/hydration/dist/index.html", { waitUntil: "load" });
    await page.waitForSelector('input[data-kind="input"]', { timeout: 10000 });
    await page.evaluate(() => {
      window.__pre = {
        root: document.querySelector("#app > [data-nl-id]"),
        textLabel: document.querySelector('[data-kind="text"] .nl-text__label'),
        button: document.querySelector("button[data-nl-id]"),
        input: document.querySelector('input[data-kind="input"]'),
        checkbox: document.querySelector('input[type="checkbox"]'),
      };
    });
    const beforeInput = await page.evaluate(() => {
      const input = document.querySelector('input[data-kind="input"]');
      const checkbox = document.querySelector('input[type="checkbox"]');
      return {
        value: input.value,
        checked: checkbox.checked,
        nodes: document.querySelectorAll("[data-nl-id]").length,
      };
    });
    await page.locator('input[type="checkbox"]').uncheck();
    const inputLocator = page.locator('input[data-kind="input"]');
    await inputLocator.fill("用户输入");
    await inputLocator.focus();
    releaseRoute();
    await navigation;
    const ready = await waitUntil(page, () => window.__hydrationReady === true, "hydration ready");
    const after = await page.evaluate(() => {
      const input = document.querySelector('input[data-kind="input"]');
      const checkbox = document.querySelector('input[type="checkbox"]');
      return {
        hydrated: window.__hydration.hydrated,
        faults: window.__hydration.faults,
        createdBefore: window.__hydration.createdBefore,
        createdAfter: window.__hydration.createdAfter,
        stats: window.__hydration.stats,
        sameRoot: window.__pre.root === document.querySelector("#app > [data-nl-id]"),
        sameTextLabel:
          window.__pre.textLabel === document.querySelector('[data-kind="text"] .nl-text__label'),
        sameButton: window.__pre.button === document.querySelector("button[data-nl-id]"),
        sameInput: window.__pre.input === input,
        sameCheckbox: window.__pre.checkbox === checkbox,
        value: input?.value,
        focused: document.activeElement === window.__pre.input,
        checked: checkbox?.checked,
        nodes: document.querySelectorAll("[data-nl-id]").length,
        text: document.getElementById("app")?.innerText ?? "",
      };
    });
    check(
      "SSR 的 input/checkbox 初值来自 HTML",
      beforeInput.value === "初始值" && beforeInput.checked === true,
      JSON.stringify(beforeInput),
    );
    check(
      "hydrate 成功不 clear、不 create（DomHost.created 与 DOM 节点身份不变）",
      ready &&
        after.hydrated === true &&
        after.faults.length === 0 &&
        after.createdBefore === 0 &&
        after.createdAfter === 0 &&
        after.sameRoot &&
        after.sameTextLabel &&
        after.sameButton &&
        after.sameInput &&
        after.sameCheckbox &&
        after.stats.created === 0 &&
        after.stats.patched === 0 &&
        after.nodes === beforeInput.nodes &&
        after.nodes === serverNodes,
      JSON.stringify({ ready, ...after, text: after.text.slice(0, 80) }),
    );
    check(
      "接管前用户输入、取消勾选与焦点在 hydrate 后保留",
      after.value === "用户输入" && after.focused === true && after.checked === false,
      JSON.stringify({ value: after.value, focused: after.focused, checked: after.checked }),
    );
    await page.getByRole("button", { name: "点我更新" }).click();
    const updated = await waitUntil(
      page,
      () => (document.body.innerText ?? "").includes("按钮点击成功"),
      "hydration click data update",
    );
    const postClick = await page.evaluate(() => ({
      events: window.__hydration.events,
      sameButton: window.__pre.button === document.querySelector("button[data-nl-id]"),
      text: document.getElementById("app")?.innerText ?? "",
    }));
    check(
      "接管后事件可用，绑定文本随 data 更新而元素身份不变",
      updated &&
        postClick.events.includes("action.hello") &&
        postClick.sameButton &&
        postClick.text.includes("按钮点击成功"),
      JSON.stringify(postClick),
    );
    check("hydration 成功路径无 JS 报错", errors.length === 0, errors.join(" | "));

    const { page: bad, errors: badErrors } = await openPage(browser, { width: 1000, height: 700 });
    await gotoRetry(bad, base + "/apps/hydration/dist/index.html?mismatch=1");
    const fallbackReady = await waitUntil(bad, () => window.__hydrationReady === true, "hydration fallback");
    const fallback = await bad.evaluate(() => ({
      hydrated: window.__hydration.hydrated,
      faults: window.__hydration.faults,
      createdBefore: window.__hydration.createdBefore,
      createdAfter: window.__hydration.createdAfter,
      text: document.getElementById("app")?.innerText ?? "",
      inputValue: document.querySelector('input[data-kind="input"]')?.value,
    }));
    check(
      "不匹配时观测到 hydration fault 并完整回退 install（重建新 DOM）",
      fallbackReady &&
        fallback.hydrated === false &&
        fallback.faults.some((f) => f.name === "hydration") &&
        fallback.createdAfter > fallback.createdBefore &&
        fallback.text.includes("先有 HTML，再接管它。") &&
        fallback.inputValue === "初始值",
      JSON.stringify(fallback),
    );
    check("hydration 回退路径无 JS 报错", badErrors.length === 0, badErrors.join(" | "));
  });
});
