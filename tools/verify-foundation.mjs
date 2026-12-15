import { resolve } from "node:path";
import { gotoRetry, openPage, runScript, waitUntil, withServer } from "./e2e.mjs";

await runScript("foundation", async ({ browser, check }) => {
  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1100, height: 800 });
    await gotoRetry(page, base + "/apps/foundation/");
    await page.waitForFunction(() => Boolean(window.__foundation));
    const ids = await page.evaluate(() => window.__foundation.ids);
    const sel = (id, tail = "") => `[id="${id}"]${tail}`;
    const events = () => page.evaluate(() => window.__foundation.events.map((e) => ({ ...e })));
    const waitEvent = (action, type) =>
      waitUntil(
        page,
        (arg) => window.__foundation.events.some((e) => e.action === arg[0] && e.type === arg[1]),
        action + "." + type,
        [action, type],
      );

    // 安装时已 open 的模态：焦点必须在模态内部。
    const initialFocus = await page.evaluate((id) => {
      const modal = document.getElementById(id);
      return Boolean(
        modal && modal.getAttribute("data-open") === "true" && modal.contains(document.activeElement),
      );
    }, ids.initialModal);
    check("初始 open 模态在挂载后拿到焦点", initialFocus);
    await page.evaluate(
      (id) => window.__foundation.sdk.patch(id, { "settings.open": false }),
      ids.initialModal,
    );
    await page.waitForFunction(
      (id) => document.getElementById(id)?.getAttribute("data-open") !== "true",
      ids.initialModal,
    );

    // DOM id 与可访问名称。
    const idsOk = await page.evaluate((mine) => {
      const email = document.getElementById(mine.email);
      const label = document.getElementById(email.getAttribute("aria-labelledby"));
      const help = document.getElementById(email.getAttribute("aria-describedby"));
      return (
        label?.textContent === "邮箱" &&
        help?.textContent === "用于登录" &&
        label?.getAttribute("data-nl-id") === label?.id
      );
    }, ids);
    let names;
    try {
      names = {
        email: await page.getByRole("textbox", { name: "邮箱" }).count(),
        note: await page.getByRole("textbox", { name: "备注" }).count(),
        fruit: await page.getByRole("combobox", { name: "水果" }).count(),
      };
    } catch {
      names = { email: 0, note: 0, fruit: 0 };
    }
    check("DOM id 与 aria 关联真实存在", idsOk);
    check(
      "可访问名称可被浏览器角色查询命中",
      names.email === 1 && names.note === 1 && names.fruit === 1,
      JSON.stringify(names),
    );

    // 类型化事件载荷。
    await page.locator(sel(ids.email)).fill("abc");
    check(
      "input 载荷带 value",
      (await waitEvent("ev.input", "input")) &&
        (await events()).some((e) => e.action === "ev.input" && e.payload?.value === "abc"),
      JSON.stringify((await events()).filter((e) => e.action === "ev.input").at(-1)),
    );
    await page.locator(sel(ids.email)).focus();
    await page.keyboard.press("Control+Shift+Enter");
    check(
      "键盘载荷带 key 与修饰键",
      (await waitEvent("ev.key", "keydown")) &&
        (await events()).some(
          (e) =>
            e.action === "ev.key" &&
            e.type === "keydown" &&
            e.payload?.key === "Enter" &&
            e.payload?.ctrlKey &&
            e.payload?.shiftKey,
        ),
    );
    await page.evaluate((id) => {
      const el = document.getElementById(id);
      el.dispatchEvent(new CompositionEvent("compositionstart", { data: "ni", bubbles: true }));
    }, ids.email);
    check(
      "composition 载荷带 data",
      (await waitEvent("ev.compose", "compositionstart")) &&
        (await events()).some((e) => e.action === "ev.compose" && e.payload?.data === "ni"),
    );
    await page.locator(sel(ids.eventButton)).click();
    check(
      "指针载荷带坐标",
      (await waitEvent("ev.pointer", "pointerdown")) &&
        (await events()).some(
          (e) =>
            e.action === "ev.pointer" &&
            typeof e.payload?.clientX === "number" &&
            typeof e.payload?.clientY === "number",
        ),
    );
    await page.locator(sel(ids.remember, " input")).click();
    check(
      "checkbox change 带 checked",
      (await waitEvent("ev.check", "change")) &&
        (await events()).some(
          (e) => e.action === "ev.check" && e.type === "change" && e.payload?.checked === true,
        ),
    );
    await page.locator(sel(ids.fruit)).selectOption("pear");
    check(
      "select change 带 value",
      (await waitEvent("ev.select", "change")) &&
        (await events()).some((e) => e.action === "ev.select" && e.payload?.value === "pear"),
    );
    await page.evaluate((id) => {
      const el = document.getElementById(id);
      el.scrollTop = 40;
    }, ids.scrollBox);
    check(
      "scroll 载荷带位置",
      (await waitEvent("ev.scroll", "scroll")) &&
        (await events()).some(
          (e) => e.action === "ev.scroll" && e.type === "scroll" && e.payload?.scrollTop > 0,
        ),
    );

    // radio：改 value 后 option 输入元素不重建，焦点仍在。
    const radioBefore = await page.evaluate((id) => {
      const el = document.getElementById(id)?.querySelector('input[value="b"]');
      el.__foundationMark = "same";
      return Boolean(el);
    }, ids.taste);
    const radioB = page.locator(sel(ids.taste, " input[value=b]"));
    await radioB.focus();
    await page.keyboard.press("Space");
    await page.waitForFunction(
      (id) => document.getElementById(id)?.querySelector('input[value="b"]')?.checked === true,
      ids.taste,
    );
    const radioAfter = await page.evaluate((id) => {
      const el = document.getElementById(id)?.querySelector('input[value="b"]');
      return { mark: el.__foundationMark, focused: document.activeElement === el, checked: el.checked };
    }, ids.taste);
    check(
      "radio 改 value 复用 input 并保留焦点",
      radioBefore && radioAfter.mark === "same" && radioAfter.focused && radioAfter.checked,
      JSON.stringify(radioAfter),
    );

    // 布局计算样式：slot 压过 app / image 默认规则；grid / 定位 / hidden。
    const layout = await page.evaluate((mine) => {
      const cs = (id) => getComputedStyle(document.getElementById(id));
      const app = cs(mine.root);
      const img = cs(mine.imageProbe);
      const grid = cs(mine.grid);
      const first = cs(mine.gridFirst);
      const abs = cs(mine.absProbe);
      const box = cs(mine.boxProbe);
      return {
        appHeight: app.height,
        imgHeight: img.height,
        imgMaxWidth: img.maxWidth,
        gridDisplay: grid.display,
        gridCols: grid.gridTemplateColumns.split(" ").length,
        spanStart: first.gridColumnStart,
        spanEnd: first.gridColumnEnd,
        absPosition: abs.position,
        absZ: abs.zIndex,
        absTop: abs.top,
        margin: box.marginTop,
        aspect: box.aspectRatio,
        overflow: box.overflow,
      };
    }, ids);
    check(
      "slot 覆盖 app / image 的默认尺寸",
      layout.appHeight === "420px" && layout.imgHeight === "77px" && layout.imgMaxWidth === "180px",
      JSON.stringify(layout),
    );
    check(
      "核心 grid 真正是 CSS Grid 并支持跨列",
      layout.gridDisplay === "grid" &&
        layout.gridCols >= 2 &&
        layout.spanStart === "1" &&
        layout.spanEnd === "span 2",
      JSON.stringify(layout),
    );
    check(
      "定位、层叠、margin、aspect-ratio、overflow 生效",
      layout.absPosition === "absolute" &&
        layout.absZ === "5" &&
        layout.absTop === "0px" &&
        layout.margin === "6px" &&
        layout.aspect !== "auto" &&
        layout.overflow === "hidden",
      JSON.stringify(layout),
    );
    const hiddenDisplayBefore = await page.evaluate(
      (id) => getComputedStyle(document.getElementById(id)).display,
      ids.hiddenProbe,
    );
    await page.evaluate((id) => window.__foundation.sdk.patch(id, { hidden: false }), ids.hiddenProbe);
    const hiddenAfter = await page.evaluate(
      (id) => ({
        display: getComputedStyle(document.getElementById(id)).display,
        same: Boolean(document.getElementById(id)),
      }),
      ids.hiddenProbe,
    );
    check(
      "hidden 真的隐藏且不销毁节点",
      hiddenDisplayBefore === "none" && hiddenAfter.same && hiddenAfter.display !== "none",
      JSON.stringify({ hiddenDisplayBefore, hiddenAfter }),
    );

    // axe：dev-only 浏览器审计脚本（vendored），要求 0 critical。
    await page.addScriptTag({ path: resolve("tools/vendor/axe.min.js") });
    const axe = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
    });
    const critical = axe.filter((v) => v.impact === "critical");
    check("axe 0 critical", critical.length === 0, JSON.stringify(critical));

    // 嵌套模态：栈顶拿焦点陷阱，关闭内层归还焦点到外层，关闭外层完成。
    await page.evaluate((id) => window.__foundation.sdk.patch(id, { "settings.open": true }), ids.outerModal);
    await page.waitForFunction(
      (arg) => document.getElementById(arg[0])?.contains(document.activeElement),
      [ids.outerModal, ids.outerButton],
    );
    const outerFocused = await page.evaluate((id) => id === document.activeElement?.id, ids.outerButton);
    const outerIsolation = await page.evaluate(() => ({
      inert: document.querySelectorAll("[inert]").length,
      locked:
        document.documentElement.style.overflow === "hidden" && document.body.style.overflow === "hidden",
    }));
    await page.evaluate((id) => window.__foundation.sdk.patch(id, { "settings.open": true }), ids.innerModal);
    await page.waitForFunction(
      (id) => document.getElementById(id)?.contains(document.activeElement),
      ids.innerModal,
    );
    const innerFocused = await page.evaluate((id) => id === document.activeElement?.id, ids.innerButton);
    const innerLocked = await page.evaluate(
      () => document.documentElement.style.overflow === "hidden" && document.body.style.overflow === "hidden",
    );
    let insideAll = true;
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press("Tab");
      insideAll =
        insideAll &&
        (await page.evaluate(
          (id) => Boolean(document.getElementById(id)?.contains(document.activeElement)),
          ids.innerModal,
        ));
    }
    await page.evaluate(
      (id) => window.__foundation.sdk.patch(id, { "settings.open": false }),
      ids.innerModal,
    );
    const returnedToOuter = await page.evaluate((id) => document.activeElement?.id === id, ids.outerButton);
    const afterInner = await page.evaluate(() => ({
      inert: document.querySelectorAll("[inert]").length,
      locked:
        document.documentElement.style.overflow === "hidden" && document.body.style.overflow === "hidden",
    }));
    await page.evaluate(
      (id) => window.__foundation.sdk.patch(id, { "settings.open": false }),
      ids.outerModal,
    );
    await page.waitForFunction(
      () =>
        document.querySelectorAll("[inert]").length === 0 &&
        document.documentElement.style.overflow !== "hidden" &&
        document.body.style.overflow !== "hidden",
    );
    const afterOuter = await page.evaluate(() => ({
      inert: document.querySelectorAll("[inert]").length,
      htmlOverflow: document.documentElement.style.overflow,
      bodyOverflow: document.body.style.overflow,
    }));
    check(
      "嵌套模态焦点栈与关闭归还",
      outerFocused && innerFocused && insideAll && returnedToOuter,
      JSON.stringify({ outerFocused, innerFocused, insideAll, returnedToOuter }),
    );
    check(
      "嵌套模态：背景 inert/滚动锁逐层生效并恢复",
      outerIsolation.inert > 0 &&
        outerIsolation.locked &&
        innerLocked &&
        afterInner.inert > 0 &&
        afterInner.locked &&
        afterOuter.inert === 0,
      JSON.stringify({ outerIsolation, innerLocked, afterInner, afterOuter }),
    );

    // 换页保存并恢复 checkbox 内部 input 的焦点。
    const rememberInput = page.locator(sel(ids.remember, " input"));
    await rememberInput.focus();
    await page.evaluate((id) => window.__foundation.sdk.activate(id), ids.pageB);
    await page.waitForFunction((id) => window.__foundation.engine.currentPage === id, ids.pageB);
    await page.evaluate((id) => window.__foundation.sdk.activate(id), ids.pageA);
    await page.waitForFunction((id) => window.__foundation.engine.currentPage === id, ids.pageA);
    const focusRestored = await page.evaluate(
      (id) => document.getElementById(id)?.querySelector("input") === document.activeElement,
      ids.remember,
    );
    check("换页恢复 checkbox 内部焦点", focusRestored);

    check("全程无 JS 报错", errors.length === 0, errors.join(" | "));
  });
});
