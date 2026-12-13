import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";

import { findBrowser } from "./browser.mjs";
const EDGE = findBrowser();
const PORT = 5199;
const BASE = "http://127.0.0.1:" + PORT + "/apps/demo/";

const server = spawn(process.execPath, ["tools/serve.mjs"], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: "ignore",
});

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  " + detail : ""));
};

const readCreated = (page) =>
  page.evaluate(() => {
    const m = document.getElementById("status").textContent.match(/已创建元素 (\d+)/);
    return m ? Number(m[1]) : -1;
  });

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1180, height: 760 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  for (let i = 0; i < 40; i++) {
    try {
      await page.goto(BASE, { waitUntil: "load" });
      break;
    } catch {
      await sleep(150);
    }
  }
  await page.waitForSelector("#app .nl-app", { timeout: 5000 });
  await sleep(300);

  check("页面加载无报错", errors.length === 0, errors.join(" | "));
  check("首屏按数据展开列表", (await page.locator(".nl-card").count()) === 3);
  const statusText = (await page.locator("#status").textContent()) ?? "";
  check("可观测性：状态栏显示 fault / resync 计数", /fault \d+ · resync \d+/.test(statusText), statusText);

  const created0 = await readCreated(page);
  await page.evaluate(() => {
    window.__first = document.querySelector(".nl-card");
  });
  await page.screenshot({ path: "apps/demo/shot-1.png" });

  // 第一次进笔记：这棵树之前没建过，必然要建
  await page.getByRole("button", { name: "笔记" }).click();
  await sleep(250);
  const created1 = await readCreated(page);
  check(
    "首次进入页面只建这一页的元素",
    created1 > created0 && created1 - created0 <= 10, // 笔记页现在是 8 个节点；上限防止整页重建
    "delta=" + (created1 - created0),
  );
  await page.screenshot({ path: "apps/demo/shot-2.png" });

  // 再来回切一次：这次一个元素都不该新建
  await page.getByRole("button", { name: "首页" }).click();
  await sleep(150);
  await page.getByRole("button", { name: "笔记" }).click();
  await sleep(150);
  const created1b = await readCreated(page);
  check("再次换页不新建任何元素", created1b === created1, created1 + " -> " + created1b);

  await page.getByRole("button", { name: "首页" }).click();
  await sleep(200);
  const sameEl = await page.evaluate(() => document.querySelector(".nl-card") === window.__first);
  check("换回来是同一个元素（没有重建）", sameEl === true);

  // 数据更新：加一条
  const before = await page.locator(".nl-card").count();
  const created2a = await readCreated(page);
  await page.getByRole("button", { name: "+ 新增一条" }).click();
  await sleep(250);
  const after = await page.locator(".nl-card").count();
  const created2b = await readCreated(page);
  check("数据多一条就多一个卡片", after === before + 1, before + " -> " + after);
  check("只创建了一张卡的元素（5 个）", created2b - created2a === 5, "delta=" + (created2b - created2a));
  await page.screenshot({ path: "apps/demo/shot-3.png" });

  // 搜索：只剩一条
  await page.fill(".nl-input", "换页");
  await sleep(350);
  check("搜索后列表被数据更新裁掉", (await page.locator(".nl-card").count()) === 1);
  await page.screenshot({ path: "apps/demo/shot-4.png" });

  // 模态：键盘走查（Tab 不跑出框、Esc 关闭、焦点归还）
  await page.getByRole("button", { name: "打开对话框" }).click();
  await sleep(150);
  const modalOpen = await page.locator('.nl-modal[data-open="true"]').count();
  const focusInModal = await page.evaluate(() => !!document.activeElement?.closest(".nl-modal"));
  check("对话框：打开后可见，焦点在框内", modalOpen === 1 && focusInModal);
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
  await page.keyboard.press("Tab");
  const tabInModal = await page.evaluate(() => !!document.activeElement?.closest(".nl-modal"));
  check("对话框：Tab 不跑出框", tabInModal);
  await page.screenshot({ path: "apps/demo/shot-modal.png" });
  await page.keyboard.press("Escape");
  await sleep(150);
  check("对话框：Esc 关闭", (await page.locator('.nl-modal[data-open="true"]').count()) === 0);
  const focusBack = await page.evaluate(() => document.activeElement?.textContent?.trim() === "打开对话框");
  check("对话框：关闭后焦点回到触发按钮", focusBack);

  // 标签页：方向键漫游 + 自动激活
  const tabButtons = page.locator('.nl-tabs [role="tab"]');
  check("标签页：渲染出三个标签", (await tabButtons.count()) === 3);
  await tabButtons.first().click();
  await sleep(120);
  await page.keyboard.press("ArrowRight");
  await sleep(120);
  const focusedTab = await page.evaluate(() => document.activeElement?.textContent?.trim());
  const selectedTab = await page.evaluate(() =>
    document.querySelector('.nl-tab[aria-selected="true"]')?.textContent?.trim(),
  );
  const panelText = await page.evaluate(() =>
    document.querySelector(".nl-tabs + .nl-text")?.textContent?.trim(),
  );
  check("标签页：方向键把焦点移到下一个", focusedTab === "未读", String(focusedTab));
  check(
    "标签页：方向键同时激活并切面板",
    selectedTab === "未读" && panelText === "未读",
    String(selectedTab) + " / " + String(panelText),
  );
  await page.keyboard.press("ArrowLeft");
  await sleep(120);
  const backTab = await page.evaluate(() => document.activeElement?.textContent?.trim());
  check("标签页：左方向键回到上一个", backTab === "全部", String(backTab));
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
  await sleep(150);
  const infoAfter = await page.getByText(/pointerdown：\d+ 次/).textContent();
  check("事件：pointerdown 已接线", infoAfter !== infoBefore, infoBefore + " -> " + infoAfter);

  const blocked = page.getByPlaceholder("受控：敲字被 prevent 拦住");
  await blocked.click();
  await page.keyboard.type("abc");
  await sleep(100);
  check("事件：prevent 生效，字符没进输入框", (await blocked.inputValue()) === "");

  // 局部树 / 移动 / 删除：demo 的笔记页
  await page.getByRole("button", { name: "笔记" }).click();
  await sleep(200);
  await page.getByRole("button", { name: "replace 这行" }).click();
  await sleep(200);
  const replaced = await page.evaluate(() =>
    [...document.querySelectorAll(".nl-text")].some((el) => el.textContent?.includes("被 replace")),
  );
  check("replace：同一节点换了内容", replaced);

  await page.getByRole("button", { name: "move 到最上面" }).click();
  await sleep(200);
  const movedFirst = await page.evaluate(() => {
    const title = [...document.querySelectorAll(".nl-text")].find((el) => el.textContent === "笔记");
    const page = title?.parentElement;
    return page?.children[0]?.textContent?.includes("被 replace") ?? false;
  });
  check("move：节点排到了最前", movedFirst);

  await page.getByRole("button", { name: "remove 上面那行" }).click();
  await sleep(200);
  const removed = await page.evaluate(
    () => ![...document.querySelectorAll(".nl-text")].some((el) => el.textContent === "点 remove 我会消失"),
  );
  check("remove：节点消失", removed);

  // 窗口化：五万条里只渲染看得见的那一段
  await page.getByRole("button", { name: "大数据" }).click();
  await sleep(400);
  const firstCount = await page.locator(".nl-list > [data-nl-id]").count();
  check("窗口化：只渲染一小段", firstCount > 0 && firstCount <= 40, "items=" + firstCount);
  const firstTop = await page.evaluate(() =>
    document.querySelector(".nl-list").style.getPropertyValue("--nl-pad-top"),
  );
  const firstText = await page.evaluate(() => document.querySelector(".nl-list > [data-nl-id]").textContent);

  await page.evaluate(() => {
    const scroller = [...document.querySelectorAll("[data-nl-id]")].find(
      (el) => el.scrollHeight > el.clientHeight + 100,
    );
    if (scroller) {
      scroller.scrollTop = 8000;
      scroller.dispatchEvent(new Event("scroll"));
    }
  });
  await sleep(400);
  const secondCount = await page.locator(".nl-list > [data-nl-id]").count();
  const secondTop = await page.evaluate(() =>
    document.querySelector(".nl-list").style.getPropertyValue("--nl-pad-top"),
  );
  const secondText = await page.evaluate(() => document.querySelector(".nl-list > [data-nl-id]").textContent);

  check(
    "窗口化：滚动后窗口跟着动",
    firstText !== secondText && secondTop !== firstTop,
    firstTop + " -> " + secondTop,
  );
  check("窗口化：节点数不随滚动变多", secondCount <= 40, "items=" + secondCount);
  check("窗口化：总高撑得起来", parseInt(secondTop) > 1000, "padTop=" + secondTop);

  // 分块装载：同一棵大树，一次装 vs 分块装，逐节点一致
  await page.goto(new URL("chunked.html", BASE).href, { waitUntil: "load" });
  await page.waitForFunction(() => Boolean(window.__chunkedResult), { timeout: 15000 });
  const chunked = await page.evaluate(() => window.__chunkedResult);
  check(
    "分块装载：与一次装载逐节点一致",
    chunked.ok && chunked.sync === chunked.chunked,
    JSON.stringify(chunked),
  );
  check("分块装载：中途让出过主线程", chunked.yields > 0, "yields=" + chunked.yields);

  check("全程无 JS 报错", errors.length === 0, errors.join(" | "));
} finally {
  await browser.close();
  server.kill();
}

const failed = results.filter((r) => !r.ok);
console.log("\n" + (failed.length === 0 ? "ALL PASS" : failed.length + " FAILED"));
process.exit(failed.length === 0 ? 0 : 1);
