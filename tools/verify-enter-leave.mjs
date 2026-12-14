// P9-02 回归：mouseenter / mouseleave 在真实浏览器里只触发目标节点自己的 handler，不沿祖先链。
// 运行前先 npm run build；本脚本复用 foundation 页的 importmap 与服务端，不改 apps/。
import { gotoRetry, openPage, runScript, waitUntil, withServer } from "./e2e.mjs";

const PANEL = "0000000000000a01";
const LINK = "0000000000000a02";
const BLANK = "0000000000000a03";

const snapshot = (page) => page.evaluate(() => window.__p902.events.map((e) => ({ ...e })));
const clear = (page) =>
  page.evaluate(() => {
    window.__p902.events.length = 0;
  });
const waitAction = (page, action) =>
  waitUntil(page, (a) => window.__p902.events.some((e) => e.action === a), action, action);
const same = (seen, expected) => JSON.stringify(seen) === JSON.stringify(expected);
const ev = (nodeId, targetId, type, action) => ({ nodeId, targetId, type, action });

await runScript("enter-leave", async ({ browser, check }) => {
  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1000, height: 700 });
    await gotoRetry(page, base + "/apps/foundation/");
    await page.waitForFunction(() => Boolean(window.__foundation));

    const rects = await page.evaluate(
      async ({ PANEL, LINK, BLANK }) => {
        const { Engine, DomHost, bindEvents } = await import("/packages/engine/dist/index.js");
        const host = new DomHost();
        const container = document.createElement("div");
        container.id = "p902-probe";
        container.style.cssText =
          "position:fixed;left:12px;top:12px;width:280px;z-index:2147483647;background:#fff;border:1px solid #888;";
        document.body.appendChild(container);
        const events = [];
        const faults = [];
        const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ":" + e.message) });
        engine.onOutbound((m) => {
          if (m.t === "event")
            events.push({ nodeId: m.nodeId, targetId: m.targetId, type: m.type, action: m.action });
        });
        engine.install({
          schema: "nlframework.tree/1",
          version: 1,
          root: {
            id: PANEL,
            kind: "column",
            order: 0,
            slot: { padding: 24, gap: 12 },
            on: { mouseenter: "panel.enter", mouseleave: "panel.leave", click: "panel.click" },
            layout: [
              {
                id: LINK,
                kind: "link",
                order: 10,
                settings: { text: "子链接", href: "#" },
                on: {
                  mouseenter: "link.enter",
                  mouseleave: "link.leave",
                  click: { action: "link.click", prevent: true },
                },
              },
              { id: BLANK, kind: "text", order: 20, settings: { text: "面板内空白区" } },
            ],
          },
        });
        bindEvents(container, engine, host);
        window.__p902 = { events, faults };
        const rect = (id) => {
          const r = document.querySelector('[data-nl-id="' + id + '"]').getBoundingClientRect();
          return { left: r.left, top: r.top, width: r.width, height: r.height };
        };
        return { panel: rect(PANEL), link: rect(LINK) };
      },
      { PANEL, LINK, BLANK },
    );

    const outside = [1, 1];
    const panelPadding = [rects.panel.left + 6, rects.panel.top + 6];
    const linkCenter = [rects.link.left + rects.link.width / 2, rects.link.top + rects.link.height / 2];
    await page.mouse.move(...outside);
    await clear(page);

    // 真正从外面进入面板的 padding 区：面板自己的 enter 正常触发。
    await page.mouse.move(...panelPadding);
    await waitAction(page, "panel.enter");
    let seen = await snapshot(page);
    check(
      "真实指针进入面板触发面板自己的 mouseenter",
      same(seen, [ev(PANEL, PANEL, "mouseenter", "panel.enter")]),
      JSON.stringify(seen),
    );

    // 指针从面板空白处移到子链接上：只应有 link.enter，不能捎带 panel.enter。
    await clear(page);
    await page.mouse.move(...linkCenter);
    await waitAction(page, "link.enter");
    seen = await snapshot(page);
    check(
      "真实指针进入子链接只触发子链接的 mouseenter",
      same(seen, [ev(LINK, LINK, "mouseenter", "link.enter")]),
      JSON.stringify(seen),
    );

    // 核心复现：鼠标从子链接移回面板内部（没有离开面板），只应有 link.leave。
    await clear(page);
    await page.mouse.move(...panelPadding);
    await waitAction(page, "link.leave");
    seen = await snapshot(page);
    check(
      "鼠标离开子链接但不离开面板时不触发面板 mouseleave",
      same(seen, [ev(LINK, LINK, "mouseleave", "link.leave")]),
      JSON.stringify(seen),
    );

    // 指针真的离开面板：面板自己的 leave 仍然触发。
    await clear(page);
    await page.mouse.move(...outside);
    await waitAction(page, "panel.leave");
    seen = await snapshot(page);
    check(
      "真实指针离开面板触发面板自己的 mouseleave",
      same(seen, [ev(PANEL, PANEL, "mouseleave", "panel.leave")]),
      JSON.stringify(seen),
    );

    // 真实 click 仍从子链接冒泡到父面板，targetId 保持最初目标。
    await clear(page);
    await page.mouse.move(...linkCenter);
    await waitAction(page, "link.enter");
    await clear(page);
    await page.mouse.click(...linkCenter);
    await waitAction(page, "link.click");
    seen = await snapshot(page);
    check(
      "真实 click 仍从子链接冒泡到父面板",
      same(seen, [ev(LINK, LINK, "click", "link.click"), ev(PANEL, LINK, "click", "panel.click")]),
      JSON.stringify(seen),
    );

    // 对子链接 DOM 直接 dispatch MouseEvent：容器捕获监听仍会进 engine.dispatch，
    // 但 enter/leave 只交给子链接自己。
    const synthetic = await page.evaluate((LINK) => {
      const link = document.querySelector('[data-nl-id="' + LINK + '"]');
      const read = () => window.__p902.events.map((e) => ({ ...e }));
      window.__p902.events.length = 0;
      link.dispatchEvent(new window.MouseEvent("mouseleave", { bubbles: false }));
      const leave = read();
      window.__p902.events.length = 0;
      link.dispatchEvent(new window.MouseEvent("mouseenter", { bubbles: false }));
      return { leave, enter: read() };
    }, LINK);
    check(
      "对子链接 dispatch MouseEvent(mouseleave) 不触发父面板 handler",
      same(synthetic.leave, [ev(LINK, LINK, "mouseleave", "link.leave")]),
      JSON.stringify(synthetic.leave),
    );
    check(
      "对子链接 dispatch MouseEvent(mouseenter) 不触发父面板 handler",
      same(synthetic.enter, [ev(LINK, LINK, "mouseenter", "link.enter")]),
      JSON.stringify(synthetic.enter),
    );

    const faults = await page.evaluate(() => window.__p902.faults);
    check("探针树安装与事件派发没有 fault", faults.length === 0, JSON.stringify(faults));
    check("页面没有 console/page error", errors.length === 0, JSON.stringify(errors));
  });
});
