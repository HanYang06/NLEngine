import { gotoRetry, openPage, runScript, waitUntil, withServer } from "./e2e.mjs";

// 结构性常量（不是时序猜测）：card 的根 + header + title + meta + body
const CARD_ELEMENTS = 5;
// 窗口化只要求「远小于五万」，不锁死某个固定窗口大小
const WINDOW_MAX_ITEMS = 60;

const readCreated = (page) =>
  page.evaluate(() => {
    const m = document.getElementById("status").textContent.match(/已创建元素 (\d+)/);
    return m ? Number(m[1]) : -1;
  });

const cardCount = (page) => page.locator(".nl-card").count();

await runScript("demo", async ({ browser, check }) => {
  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1180, height: 760 });
    await gotoRetry(page, base + "/apps/demo/");
    await page.waitForSelector("#app .nl-app", { timeout: 5000 });
    const ready = await waitUntil(page, () => document.querySelectorAll(".nl-card").length === 3, "首屏列表");

    check("页面加载无报错", errors.length === 0, errors.join(" | "));
    check("首屏按数据展开列表", ready && (await cardCount(page)) === 3);
    const statusText = (await page.locator("#status").textContent()) ?? "";
    check("可观测性：状态栏显示 fault / resync 计数", /fault \d+ · resync \d+/.test(statusText), statusText);

    const created0 = await readCreated(page);
    await page.evaluate(() => {
      window.__first = document.querySelector(".nl-card");
    });
    await page.screenshot({ path: "apps/demo/shot-1.png" });

    // 第一次进笔记：这棵树之前没建过，必然要建
    await page.getByRole("button", { name: "笔记" }).click();
    const notesShown = await waitUntil(
      page,
      () => [...document.querySelectorAll(".nl-text")].some((el) => el.textContent === "笔记"),
      "笔记页上屏",
    );
    const created1 = await readCreated(page);
    // P9-01 后 text/button 各多建一个内部 text span；这一页有 7 个文本对象，旧上限 12 + 7 = 19。
    check(
      "首次进入页面只建这一页的元素",
      notesShown && created1 > created0 && created1 - created0 <= 19,
      "delta=" + (created1 - created0),
    );
    await page.screenshot({ path: "apps/demo/shot-2.png" });

    // 再来回切一次：这次一个元素都不该新建
    await page.getByRole("button", { name: "首页" }).click();
    await waitUntil(page, () => document.querySelectorAll(".nl-card").length === 3, "回首页");
    await page.getByRole("button", { name: "笔记" }).click();
    await waitUntil(
      page,
      () => [...document.querySelectorAll(".nl-text")].some((el) => el.textContent === "笔记"),
      "再进笔记",
    );
    const created1b = await readCreated(page);
    check("再次换页不新建任何元素", created1b === created1, created1 + " -> " + created1b);

    await page.getByRole("button", { name: "首页" }).click();
    await waitUntil(page, () => document.querySelectorAll(".nl-card").length === 3, "回首页");
    const sameEl = await page.evaluate(() => document.querySelector(".nl-card") === window.__first);
    check("换回来是同一个元素（没有重建）", sameEl === true);

    // 数据更新：加一条
    const before = await cardCount(page);
    const created2a = await readCreated(page);
    await page.getByRole("button", { name: "+ 新增一条" }).click();
    const added = await waitUntil(
      page,
      (prev) => document.querySelectorAll(".nl-card").length === prev + 1,
      "列表加一条",
      before,
    );
    const after = await cardCount(page);
    const created2b = await readCreated(page);
    check("数据多一条就多一个卡片", added && after === before + 1, before + " -> " + after);
    check(
      "只创建了一张卡的元素（" + CARD_ELEMENTS + " 个）",
      created2b - created2a === CARD_ELEMENTS,
      "delta=" + (created2b - created2a),
    );
    await page.screenshot({ path: "apps/demo/shot-3.png" });

    // 搜索：只剩一条
    await page.fill(".nl-input", "换页");
    const filtered = await waitUntil(
      page,
      () => document.querySelectorAll(".nl-card").length === 1,
      "搜索过滤",
    );
    check("搜索后列表被数据更新裁掉", filtered);
    await page.screenshot({ path: "apps/demo/shot-4.png" });

    // 模态：键盘走查（Tab 不跑出框、Esc 关闭、焦点归还）
    const openModal = page.getByRole("button", { name: "打开对话框" });
    await openModal.focus();
    await page.keyboard.press("Enter");
    const modalOpen = await waitUntil(
      page,
      () =>
        Boolean(document.querySelector('.nl-modal[data-open="true"]')) &&
        Boolean(document.activeElement?.closest(".nl-modal")),
      "对话框打开且焦点在框内",
    );
    check("对话框：打开后可见，焦点在框内", modalOpen);
    const modalA11y = await page.evaluate(() => {
      const el = document.querySelector(".nl-modal");
      return {
        role: el?.getAttribute("role"),
        modal: el?.getAttribute("aria-modal"),
        label: el?.getAttribute("aria-label"),
      };
    });
    check(
      "无障碍：对话框 role / aria-modal / aria-label 正确",
      modalA11y.role === "dialog" && modalA11y.modal === "true" && modalA11y.label === "示例对话框",
    );
    const modalIsolation = await page.evaluate(() => {
      const modal = document.querySelector('.nl-modal[data-open="true"]');
      if (!modal) return null;
      const path = new Set();
      for (let el = modal; el && el !== document.body; el = el.parentElement) path.add(el);
      let total = 0;
      let missing = 0;
      for (const node of path) {
        const parent = node.parentElement;
        if (!parent) continue;
        for (const sibling of parent.children) {
          if (sibling === node) continue;
          total++;
          if (!sibling.hasAttribute("inert")) missing++;
        }
      }
      return {
        htmlOverflow: document.documentElement.style.overflow,
        bodyOverflow: document.body.style.overflow,
        total,
        missing,
      };
    });
    check(
      "对话框：背景 inert 且滚动锁生效",
      Boolean(modalIsolation) &&
        modalIsolation.total > 0 &&
        modalIsolation.missing === 0 &&
        modalIsolation.htmlOverflow === "hidden" &&
        modalIsolation.bodyOverflow === "hidden",
      JSON.stringify(modalIsolation),
    );
    const scrollBefore = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 600);
    const scrollAfter = await page.evaluate(() => window.scrollY);
    check("对话框：背景滚轮被锁住", scrollBefore === scrollAfter, scrollBefore + " -> " + scrollAfter);
    await page.keyboard.press("Tab");
    const tabInModal = await page.evaluate(() => !!document.activeElement?.closest(".nl-modal"));
    check("对话框：Tab 不跑出框", tabInModal);
    await page.screenshot({ path: "apps/demo/shot-modal.png" });
    await page.keyboard.press("Escape");
    const closed = await waitUntil(
      page,
      () =>
        !document.querySelector('.nl-modal[data-open="true"]') &&
        document.activeElement?.textContent?.trim() === "打开对话框",
      "对话框关闭并归还焦点",
    );
    check("对话框：Esc 关闭", closed);
    const focusBack = await page.evaluate(() => document.activeElement?.textContent?.trim() === "打开对话框");
    check("对话框：关闭后焦点回到触发按钮", focusBack);
    const isolationRestored = await page.evaluate(() => ({
      htmlOverflow: document.documentElement.style.overflow,
      bodyOverflow: document.body.style.overflow,
      inert: document.querySelectorAll("[inert]").length,
    }));
    check(
      "对话框：关闭后滚动锁与 inert 恢复",
      isolationRestored.htmlOverflow !== "hidden" &&
        isolationRestored.bodyOverflow !== "hidden" &&
        isolationRestored.inert === 0,
      JSON.stringify(isolationRestored),
    );

    // 标签页：方向键漫游 + 自动激活
    const tabButtons = page.locator('.nl-tabs [role="tab"]');
    check("标签页：渲染出三个标签", (await tabButtons.count()) === 3);
    await tabButtons.first().click();
    await page.keyboard.press("ArrowRight");
    const nextTab = await waitUntil(
      page,
      () =>
        document.activeElement?.textContent?.trim() === "未读" &&
        document.querySelector('.nl-tab[aria-selected="true"]')?.textContent?.trim() === "未读",
      "方向键切到未读",
    );
    check("标签页：方向键把焦点移到下一个", nextTab);
    const panelText = await page.evaluate(() =>
      document.querySelector(".nl-tabs + .nl-text")?.textContent?.trim(),
    );
    check("标签页：方向键同时激活并切面板", nextTab && panelText === "未读", String(panelText));
    await page.keyboard.press("ArrowLeft");
    const backTab = await waitUntil(
      page,
      () => document.activeElement?.textContent?.trim() === "全部",
      "左方向键回到全部",
    );
    check("标签页：左方向键回到上一个", backTab);
    const tabsA11y = await page.evaluate(() => {
      const list = document.querySelector(".nl-tabs");
      const tab = document.querySelector('.nl-tab[aria-selected="true"]');
      return {
        list: list?.getAttribute("role"),
        tab: tab?.getAttribute("role"),
        selected: tab?.getAttribute("aria-selected"),
      };
    });
    check(
      "无障碍：标签页 role / aria-selected 正确",
      tabsA11y.list === "tablist" && tabsA11y.tab === "tab" && tabsA11y.selected === "true",
    );
    const liveRegion = await page.evaluate(() => document.querySelector('[aria-live="polite"]') !== null);
    check("无障碍：live region 已接线", liveRegion);

    // 事件：pointerdown 接线 + prevent 生效
    const infoBefore = await page.getByText(/pointerdown：\d+ 次/).textContent();
    await page.locator(".nl-card").first().click();
    const pointerFired = await waitUntil(
      page,
      (prev) => {
        const el = [...document.querySelectorAll(".nl-text")].find((n) =>
          /pointerdown：\d+ 次/.test(n.textContent ?? ""),
        );
        return el && el.textContent !== prev;
      },
      "pointerdown 计数",
      infoBefore,
    );
    const infoAfter = await page.getByText(/pointerdown：\d+ 次/).textContent();
    check("事件：pointerdown 已接线", pointerFired, infoBefore + " -> " + infoAfter);

    const blocked = page.getByPlaceholder("受控：敲字被 prevent 拦住");
    await blocked.click();
    await page.keyboard.type("abc");
    check("事件：prevent 生效，字符没进输入框", (await blocked.inputValue()) === "");

    // 局部树 / 移动 / 删除：demo 的笔记页
    await page.getByRole("button", { name: "笔记" }).click();
    await waitUntil(
      page,
      () => [...document.querySelectorAll(".nl-text")].some((el) => el.textContent === "笔记"),
      "进笔记页",
    );
    await page.getByRole("button", { name: "replace 这行" }).click();
    const replaced = await waitUntil(
      page,
      () => [...document.querySelectorAll(".nl-text")].some((el) => el.textContent?.includes("被 replace")),
      "replace 生效",
    );
    check("replace：同一节点换了内容", replaced);

    await page.getByRole("button", { name: "move 到最上面" }).click();
    const movedFirst = await waitUntil(
      page,
      () => {
        const title = [...document.querySelectorAll(".nl-text")].find((el) => el.textContent === "笔记");
        return title?.parentElement?.children[0]?.textContent?.includes("被 replace") ?? false;
      },
      "move 生效",
    );
    check("move：节点排到了最前", movedFirst);

    await page.getByRole("button", { name: "remove 上面那行" }).click();
    const removed = await waitUntil(
      page,
      () => ![...document.querySelectorAll(".nl-text")].some((el) => el.textContent === "点 remove 我会消失"),
      "remove 生效",
    );
    check("remove：节点消失", removed);

    // 输入法：合成期间不写 value（需要 bindEvents 传 host 才生效）
    const sourceInput = page.getByPlaceholder("输入会写进 data");
    const boundInput = page.getByPlaceholder("受控：value 来自 data");
    await sourceInput.fill("A");
    await boundInput.click();
    await page.evaluate(() => {
      const el = document.querySelector('input[placeholder="受控：value 来自 data"]');
      el.value = "拼";
      el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
      el.dispatchEvent(new InputEvent("input", { bubbles: true, data: "拼" }));
    });
    await sourceInput.fill("B");
    const duringCompose = await boundInput.inputValue();
    check("输入法：合成期间不写 value", duringCompose === "拼", duringCompose);
    await page.evaluate(() => {
      const el = document.querySelector('input[placeholder="受控：value 来自 data"]');
      el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
    });
    await sourceInput.fill("C");
    const afterCompose = await boundInput.inputValue();
    check("输入法：合成结束后恢复受控", afterCompose === "C", afterCompose);

    // 窗口化：五万条里只渲染看得见的那一段
    await page.getByRole("button", { name: "大数据" }).click();
    const windowed = await waitUntil(
      page,
      () => document.querySelectorAll(".nl-list > [data-nl-id]").length > 0,
      "窗口化上屏",
    );
    const firstCount = await page.locator(".nl-list > [data-nl-id]").count();
    check(
      "窗口化：只渲染一小段",
      windowed && firstCount > 0 && firstCount <= WINDOW_MAX_ITEMS,
      "items=" + firstCount,
    );
    const firstTop = await page.evaluate(() =>
      document.querySelector(".nl-list").style.getPropertyValue("--nl-pad-top"),
    );
    const firstText = await page.evaluate(
      () => document.querySelector(".nl-list > [data-nl-id]").textContent,
    );

    await page.evaluate(() => {
      const scroller = [...document.querySelectorAll("[data-nl-id]")].find(
        (el) => el.scrollHeight > el.clientHeight + 100,
      );
      if (scroller) {
        scroller.scrollTop = 8000;
        scroller.dispatchEvent(new Event("scroll"));
      }
    });
    const scrolled = await waitUntil(
      page,
      (prev) => document.querySelector(".nl-list")?.style.getPropertyValue("--nl-pad-top") !== prev,
      "滚动后窗口更新",
      firstTop,
    );
    const secondCount = await page.locator(".nl-list > [data-nl-id]").count();
    const secondTop = await page.evaluate(() =>
      document.querySelector(".nl-list").style.getPropertyValue("--nl-pad-top"),
    );
    const secondText = await page.evaluate(
      () => document.querySelector(".nl-list > [data-nl-id]").textContent,
    );

    check(
      "窗口化：滚动后窗口跟着动",
      scrolled && firstText !== secondText && secondTop !== firstTop,
      firstTop + " -> " + secondTop,
    );
    check("窗口化：节点数不随滚动变多", secondCount <= WINDOW_MAX_ITEMS, "items=" + secondCount);
    check("窗口化：总高撑得起来", parseInt(secondTop) > 1000, "padTop=" + secondTop);

    // resize：容器尺寸变化会重新上报几何（observeResize 接线）
    const geoBefore = Number(
      ((await page.locator("#status").textContent()) ?? "").match(/geo (\d+)/)?.[1] ?? -1,
    );
    await page.setViewportSize({ width: 980, height: 620 });
    const geoChanged = await waitUntil(
      page,
      (prev) => {
        const m = (document.querySelector("#status")?.textContent ?? "").match(/geo (\d+)/);
        return m ? Number(m[1]) > prev : false;
      },
      "resize 触发几何回流",
      geoBefore,
    );
    check(
      "resize：容器尺寸变化会重报几何",
      geoChanged && geoBefore >= 0,
      "geo=" + geoBefore + " -> " + ((await page.locator("#status").textContent()) ?? ""),
    );

    // 分块装载：同一棵大树，一次装 vs 分块装，逐节点一致
    await page.goto(new URL("chunked.html", base + "/apps/demo/").href, { waitUntil: "load" });
    await page.waitForFunction(() => Boolean(window.__chunkedResult), { timeout: 15000 });
    const chunked = await page.evaluate(() => window.__chunkedResult);
    check(
      "分块装载：与一次装载逐节点一致",
      chunked.ok && chunked.sync === chunked.chunked,
      JSON.stringify(chunked),
    );
    check("分块装载：中途让出过主线程", chunked.yields > 0, "yields=" + chunked.yields);

    check("全程无 JS 报错", errors.length === 0, errors.join(" | "));
  });
});
