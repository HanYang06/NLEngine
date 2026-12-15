// P9-08 回归：真实浏览器里 pointerenter/pointerleave 能进 engine.dispatch，
// 且 relatedTarget 通过 findId 映射为 payload.relatedTargetId（树外/找不到时不设）。
// 运行前先 npm run build；复用 foundation 页的 importmap 与 tools/e2e.mjs 的服务器。
import { gotoRetry, openPage, runScript, waitUntil, withServer } from "./e2e.mjs";

const PANEL = "0000000000000b01";
const A = "0000000000000b02";
const B = "0000000000000b03";
const BLANK = "0000000000000b04";
const OUTSIDE = "ffffffffffffffff";

const snapshot = (page) =>
  page.evaluate(() =>
    window.__p908.events.map((e) => ({ ...e, payload: e.payload ? { ...e.payload } : undefined })),
  );
const clear = (page) =>
  page.evaluate(() => {
    window.__p908.events.length = 0;
  });
const waitActions = (page, actions) =>
  waitUntil(
    page,
    (list) => list.every((a) => window.__p908.events.some((e) => e.action === a)),
    actions.join(" + "),
    actions,
  );
const actionNames = (seen) =>
  seen
    .map((e) => e.action)
    .sort()
    .join(",");
const one = (seen, action) => seen.filter((e) => e.action === action);
const hasRelated = (e) => Boolean(e && e.payload && "relatedTargetId" in e.payload);

await runScript("event-payload", async ({ browser, check }) => {
  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1000, height: 700 });
    await gotoRetry(page, base + "/apps/foundation/");
    await page.waitForFunction(() => Boolean(window.__foundation));

    const rects = await page.evaluate(
      async ({ PANEL, A, B, BLANK }) => {
        const { Engine, DomHost, bindEvents } = await import("/packages/engine/dist/index.js");
        const host = new DomHost();
        const container = document.createElement("div");
        container.id = "p908-probe";
        container.style.cssText =
          "position:fixed;left:12px;top:12px;width:280px;z-index:2147483647;background:#fff;border:1px solid #888;";
        document.body.appendChild(container);
        const events = [];
        const faults = [];
        const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ":" + e.message) });
        engine.onOutbound((m) => {
          if (m.t === "event")
            events.push({
              nodeId: m.nodeId,
              targetId: m.targetId,
              type: m.type,
              action: m.action,
              payload: m.payload ? { ...m.payload } : undefined,
            });
        });
        engine.install({
          schema: "nlframework.tree/1",
          version: 1,
          root: {
            id: PANEL,
            kind: "column",
            order: 0,
            slot: { padding: 24, gap: 10 },
            on: {
              pointerenter: "panel.pointerenter",
              pointerleave: "panel.pointerleave",
              mouseenter: "panel.mouseenter",
              mouseleave: "panel.mouseleave",
            },
            layout: [
              {
                id: A,
                kind: "link",
                order: 10,
                settings: { text: "子链接 A", href: "#" },
                on: {
                  pointerenter: "a.pointerenter",
                  pointerleave: "a.pointerleave",
                  mouseenter: "a.mouseenter",
                  mouseleave: "a.mouseleave",
                  focusin: "a.focusin",
                  focusout: "a.focusout",
                },
              },
              {
                id: B,
                kind: "link",
                order: 20,
                settings: { text: "子链接 B", href: "#" },
                on: {
                  pointerenter: "b.pointerenter",
                  pointerleave: "b.pointerleave",
                  focusin: "b.focusin",
                  focusout: "b.focusout",
                },
              },
              { id: BLANK, kind: "text", order: 30, settings: { text: "面板内空白区" } },
            ],
          },
        });
        bindEvents(container, engine, host);
        window.__p908 = { events, faults };
        const rect = (id) => {
          const r = document.querySelector('[data-nl-id="' + id + '"]').getBoundingClientRect();
          return { left: r.left, top: r.top, width: r.width, height: r.height };
        };
        return { panel: rect(PANEL), a: rect(A), b: rect(B) };
      },
      { PANEL, A, B, BLANK },
    );

    const outside = [1, 1];
    const panelPadding = [rects.panel.left + 6, rects.panel.top + 6];
    const aCenter = [rects.a.left + rects.a.width / 2, rects.a.top + rects.a.height / 2];
    await page.mouse.move(...outside);
    await clear(page);

    // 1) 真实指针从树外进入面板 padding 区：pointerenter/mouseenter 各触发一次，relatedTarget 在树外不映射。
    await page.mouse.move(...panelPadding);
    await waitActions(page, ["panel.pointerenter", "panel.mouseenter"]);
    let seen = await snapshot(page);
    let pe = one(seen, "panel.pointerenter");
    let me = one(seen, "panel.mouseenter");
    check(
      "真实指针进入面板：pointerenter/mouseenter 各一次",
      actionNames(seen) === "panel.mouseenter,panel.pointerenter" && pe.length === 1 && me.length === 1,
      actionNames(seen),
    );
    check(
      "面板 pointerenter 载荷带 pointerType=mouse、clientX，树外 relatedTarget 不设 id",
      pe.length === 1 &&
        pe[0].nodeId === PANEL &&
        pe[0].targetId === PANEL &&
        pe[0].payload?.pointerType === "mouse" &&
        typeof pe[0].payload?.clientX === "number" &&
        !hasRelated(pe[0]),
      JSON.stringify(pe[0]),
    );
    check(
      "面板 mouseenter 的树外 relatedTarget 不设 id",
      me.length === 1 && !hasRelated(me[0]),
      JSON.stringify(me[0]),
    );

    // 2) 指针进入子链接 A：pointerenter/pointerleave 只交给 A（不沿祖先），relatedTarget 映射到面板。
    await clear(page);
    await page.mouse.move(...aCenter);
    await waitActions(page, ["a.pointerenter", "a.mouseenter"]);
    seen = await snapshot(page);
    const ape = one(seen, "a.pointerenter");
    const ame = one(seen, "a.mouseenter");
    check(
      "真实指针进入子链接：只触发子链接自己的 pointerenter/mouseenter",
      actionNames(seen) === "a.mouseenter,a.pointerenter" && ape.length === 1 && ame.length === 1,
      actionNames(seen),
    );
    check(
      "子链接 pointerenter 载荷带 pointerType=mouse、relatedTargetId=面板",
      ape.length === 1 &&
        ape[0].nodeId === A &&
        ape[0].targetId === A &&
        ape[0].payload?.pointerType === "mouse" &&
        ape[0].payload?.relatedTargetId === PANEL,
      JSON.stringify(ape[0]),
    );
    check(
      "子链接 mouseenter 的 relatedTargetId 映射到面板",
      ame.length === 1 && ame[0].payload?.relatedTargetId === PANEL,
      JSON.stringify(ame[0]),
    );

    // 3) 指针从子链接移回面板内部：只触发子链接 pointerleave/mouseleave，relatedTargetId=面板。
    await clear(page);
    await page.mouse.move(...panelPadding);
    await waitActions(page, ["a.pointerleave", "a.mouseleave"]);
    seen = await snapshot(page);
    const apl = one(seen, "a.pointerleave");
    const aml = one(seen, "a.mouseleave");
    check(
      "真实指针离开子链接回面板内：只触发子链接自己的 pointerleave/mouseleave",
      actionNames(seen) === "a.mouseleave,a.pointerleave" && apl.length === 1 && aml.length === 1,
      actionNames(seen),
    );
    check(
      "子链接 pointerleave 载荷带 pointerType=mouse、relatedTargetId=面板",
      apl.length === 1 &&
        apl[0].nodeId === A &&
        apl[0].targetId === A &&
        apl[0].payload?.pointerType === "mouse" &&
        apl[0].payload?.relatedTargetId === PANEL,
      JSON.stringify(apl[0]),
    );
    check(
      "子链接 mouseleave 的 relatedTargetId 映射到面板",
      aml.length === 1 && aml[0].payload?.relatedTargetId === PANEL,
      JSON.stringify(aml[0]),
    );

    // 4) 指针真正离开面板：只触发面板自己的 pointerleave/mouseleave，树外 relatedTarget 不设 id。
    await clear(page);
    await page.mouse.move(...outside);
    await waitActions(page, ["panel.pointerleave", "panel.mouseleave"]);
    seen = await snapshot(page);
    const ppl = one(seen, "panel.pointerleave");
    const pml = one(seen, "panel.mouseleave");
    check(
      "真实指针离开面板：只触发面板自己的 pointerleave/mouseleave",
      actionNames(seen) === "panel.mouseleave,panel.pointerleave" && ppl.length === 1 && pml.length === 1,
      actionNames(seen),
    );
    check(
      "面板 pointerleave 载荷带 pointerType=mouse，树外 relatedTarget 不设 id",
      ppl.length === 1 && ppl[0].payload?.pointerType === "mouse" && !hasRelated(ppl[0]),
      JSON.stringify(ppl[0]),
    );
    check(
      "面板 mouseleave 的树外 relatedTarget 不设 id",
      pml.length === 1 && !hasRelated(pml[0]),
      JSON.stringify(pml[0]),
    );

    // 5) focusin：从树外（foundation 的初始焦点）进入 A，relatedTarget 不属于本树，不设 id。
    const focusA = await page.evaluate((A) => {
      const link = document.querySelector('[data-nl-id="' + A + '"]');
      window.__p908.events.length = 0;
      link.focus();
      const focused = document.activeElement === link;
      return {
        focused,
        events: window.__p908.events.map((e) => ({
          ...e,
          payload: e.payload ? { ...e.payload } : undefined,
        })),
      };
    }, A);
    check(
      "真实 focus() 触发子链接 focusin，树外 relatedTarget 不设 id",
      focusA.focused &&
        actionNames(focusA.events) === "a.focusin" &&
        !hasRelated(focusA.events[0]) &&
        focusA.events[0].nodeId === A &&
        focusA.events[0].targetId === A,
      JSON.stringify(focusA),
    );

    // 6) 真实焦点从 A 移到 B：A.focusout 的 relatedTargetId=B，B.focusin 的 relatedTargetId=A。
    const focusB = await page.evaluate((B) => {
      window.__p908.events.length = 0;
      document.querySelector('[data-nl-id="' + B + '"]').focus();
      return window.__p908.events.map((e) => ({
        ...e,
        payload: e.payload ? { ...e.payload } : undefined,
      }));
    }, B);
    const outA = one(focusB, "a.focusout");
    const inB = one(focusB, "b.focusin");
    check(
      "真实焦点 A→B：focusout/focusin 的 relatedTargetId 互相对映",
      actionNames(focusB) === "a.focusout,b.focusin" &&
        outA.length === 1 &&
        inB.length === 1 &&
        outA[0].nodeId === A &&
        outA[0].targetId === A &&
        outA[0].payload?.relatedTargetId === B &&
        inB[0].nodeId === B &&
        inB[0].targetId === B &&
        inB[0].payload?.relatedTargetId === A,
      JSON.stringify(focusB),
    );

    // 7) B.blur()：relatedTarget 为 null，不设 relatedTargetId。
    const blurB = await page.evaluate((B) => {
      window.__p908.events.length = 0;
      document.querySelector('[data-nl-id="' + B + '"]').blur();
      return window.__p908.events.map((e) => ({
        ...e,
        payload: e.payload ? { ...e.payload } : undefined,
      }));
    }, B);
    check(
      "真实 blur 后 focusout 的 relatedTarget 为 null，不设 relatedTargetId",
      actionNames(blurB) === "b.focusout" && blurB[0].nodeId === B && !hasRelated(blurB[0]),
      JSON.stringify(blurB),
    );

    // 8) 合成 focusout：relatedTarget 在容器外但带 data-nl-id（属于另一棵树），仍然不设 id。
    const synthetic = await page.evaluate(
      ({ A, OUTSIDE }) => {
        const link = document.querySelector('[data-nl-id="' + A + '"]');
        let outside = document.getElementById("p908-outside");
        if (!outside) {
          outside = document.createElement("div");
          outside.id = "p908-outside";
          outside.setAttribute("data-nl-id", OUTSIDE);
          outside.textContent = "树外节点";
          document.body.appendChild(outside);
        }
        link.focus();
        window.__p908.events.length = 0;
        link.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true, relatedTarget: outside }));
        return window.__p908.events.map((e) => ({
          ...e,
          payload: e.payload ? { ...e.payload } : undefined,
        }));
      },
      { A, OUTSIDE },
    );
    check(
      "树外但带 data-nl-id 的 relatedTarget 不映射为 relatedTargetId",
      actionNames(synthetic) === "a.focusout" && synthetic[0].nodeId === A && !hasRelated(synthetic[0]),
      JSON.stringify(synthetic),
    );

    const collectionIdentity = await page.evaluate(async () => {
      const { Engine, DomHost, bindEvents } = await import("/packages/engine/dist/index.js");
      const host = new DomHost();
      const container = document.createElement("div");
      container.id = "p701-probe";
      container.style.cssText =
        "position:fixed;left:320px;top:12px;width:240px;z-index:2147483647;background:#fff;border:1px solid #888;";
      document.body.appendChild(container);
      const events = [];
      const faults = [];
      let next = 0x700;
      const engine = new Engine({
        host,
        container,
        onFault: (e) => faults.push(e.name + ":" + e.message),
        newId: () => (next++).toString(16).padStart(16, "0"),
      });
      engine.onOutbound((m) => {
        if (m.t !== "event") return;
        events.push({
          nodeId: m.nodeId,
          targetId: m.targetId,
          collectionId: m.collectionId,
          itemKey: m.itemKey,
          action: m.action,
        });
      });
      engine.install({
        schema: "nlframework.tree/1",
        version: 1,
        data: {
          feed: [
            { id: "a", title: "甲" },
            { id: "b", title: "乙" },
          ],
        },
        root: {
          id: "0000000000000c01",
          kind: "column",
          order: 0,
          layout: [
            {
              id: "0000000000000c02",
              kind: "list",
              order: 10,
              collection: {
                source: "feed",
                key: "id",
                templates: {
                  item: {
                    id: "0000000000000c03",
                    kind: "button",
                    order: 0,
                    settings: { text: "" },
                    bind: { text: "item.title" },
                    on: { click: "item.open" },
                  },
                },
              },
            },
          ],
        },
      });
      bindEvents(container, engine, host);
      const list = container.querySelector('[data-nl-id="0000000000000c02"]');
      const beforeIds = [...list.children].map((el) => el.getAttribute("data-nl-id"));
      const aButton = list.children[0];
      const click = () => {
        aButton.click();
        return events[events.length - 1];
      };
      const first = click();
      engine.applyData({
        feed: [
          { id: "b", title: "乙" },
          { id: "a", title: "甲" },
        ],
      });
      const afterIds = [...list.children].map((el) => el.getAttribute("data-nl-id"));
      const aReused = list.children[1] === aButton;
      const aAgain = click();
      const bButton = list.children[0];
      bButton.click();
      const b = events[events.length - 1];
      const aLast = click();
      return {
        faults,
        first,
        aAgain,
        b,
        aLast,
        beforeIds,
        afterIds,
        aReused,
      };
    });
    check(
      "集合实例内 DOM click 的 event 带 collectionId 与 itemKey",
      collectionIdentity.first.collectionId === "0000000000000c02" &&
        collectionIdentity.first.itemKey === "a" &&
        collectionIdentity.first.action === "item.open",
      JSON.stringify(collectionIdentity.first),
    );
    check(
      "数据重排后同一个条目节点复用，再次 click 的 itemKey 与节点 id 不变",
      collectionIdentity.aReused &&
        JSON.stringify(collectionIdentity.afterIds) ===
          JSON.stringify(collectionIdentity.beforeIds.slice().reverse()) &&
        collectionIdentity.aAgain.itemKey === "a" &&
        collectionIdentity.aAgain.nodeId === collectionIdentity.first.nodeId &&
        collectionIdentity.aLast.itemKey === "a" &&
        collectionIdentity.aLast.collectionId === "0000000000000c02",
      JSON.stringify(collectionIdentity),
    );
    check(
      "数据重排后新首条目的 DOM click 带自己的 itemKey",
      collectionIdentity.b.itemKey === "b" && collectionIdentity.b.nodeId !== collectionIdentity.first.nodeId,
      JSON.stringify(collectionIdentity),
    );
    check(
      "集合事件身份回归没有 fault",
      collectionIdentity.faults.length === 0,
      JSON.stringify(collectionIdentity.faults),
    );

    const faults = await page.evaluate(() => window.__p908.faults);
    check(
      "pointerenter/pointerleave handler 安装与派发没有 fault",
      faults.length === 0,
      JSON.stringify(faults),
    );
    check("页面没有 console/page error", errors.length === 0, JSON.stringify(errors));
  });
});
