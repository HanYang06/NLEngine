import { gotoRetry, openPage, runScript, withServer } from "./e2e.mjs";

const id = (n) => n.toString(16).padStart(16, "0");

// 与单测同一组场景：四类文本 kind 和 card 的文本与 layout 子节点共存；另有纯文本对照与 card 的 :empty 隐藏。
const CONTAINERS = [
  {
    key: "text",
    id: id(2),
    kind: "text",
    setKey: "settings.text",
    text: "文本",
    layout: [id(30), id(31)],
    addedId: id(90),
    settings: { text: "文本" },
  },
  {
    key: "button",
    id: id(3),
    kind: "button",
    setKey: "settings.text",
    text: "按钮",
    layout: [id(32)],
    addedId: id(91),
    settings: { text: "按钮" },
  },
  {
    key: "link",
    id: id(4),
    kind: "link",
    setKey: "settings.text",
    text: "链接",
    layout: [id(33), id(34)],
    addedId: id(92),
    settings: { text: "链接", href: "https://example.com/a" },
  },
  {
    key: "tab",
    id: id(5),
    kind: "tab",
    setKey: "settings.label",
    text: "标签",
    layout: [id(35)],
    addedId: id(93),
    settings: { label: "标签", selected: true },
  },
];

const PURE = [
  { key: "text", id: id(6), kind: "text", text: "纯文本", settings: { text: "纯文本" } },
  { key: "button", id: id(7), kind: "button", text: "纯按钮", settings: { text: "纯按钮" } },
  {
    key: "link",
    id: id(8),
    kind: "link",
    text: "纯链接",
    settings: { text: "纯链接", href: "https://example.com" },
  },
  { key: "tab", id: id(9), kind: "tab", text: "纯标签", settings: { label: "纯标签" } },
];

function buildDoc() {
  const childText = {
    [id(30)]: "甲",
    [id(31)]: "乙",
    [id(32)]: "丙",
    [id(33)]: "丁",
    [id(34)]: "戊",
    [id(35)]: "己",
  };
  const children = (ids) =>
    ids.map((childId, i) => ({
      id: childId,
      kind: "text",
      order: (i + 1) * 10,
      settings: { text: childText[childId] },
    }));
  return {
    schema: "nlframework.tree/1",
    version: 1,
    data: {},
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        ...CONTAINERS.map((c, i) => ({
          id: c.id,
          kind: c.kind,
          order: (i + 1) * 10,
          settings: c.settings,
          layout: children(c.layout),
        })),
        ...PURE.map((p, i) => ({ id: p.id, kind: p.kind, order: 50 + i * 10, settings: p.settings })),
      ],
    },
  };
}

await runScript("composition", async ({ browser, check }) => {
  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1000, height: 800 });
    await gotoRetry(page, base + "/apps/foundation/");
    await page.waitForFunction(() => Boolean(window.__foundation));

    const ready = await page.evaluate(
      async (cfg) => {
        const { Engine, DomHost } = await import("/packages/engine/dist/index.js");
        const container = document.createElement("div");
        container.id = "composition-root";
        document.body.append(container);
        const host = new DomHost();
        const faults = [];
        const engine = new Engine({
          host,
          container,
          onFault: (e) => faults.push(e.name + ": " + e.message),
        });
        engine.install(cfg.doc);
        window.__composition = { engine, host, container, faults, meta: cfg.meta };
        return { faults: [...faults], storeSize: engine.store.nodes.size };
      },
      { doc: buildDoc(), meta: { containers: CONTAINERS, pure: PURE } },
    );
    check(
      "装载成功：无 fault",
      ready.faults.length === 0 && ready.storeSize === 15,
      ready.faults.join(" | "),
    );

    const initial = await page.evaluate(() => {
      const { engine, container, meta } = window.__composition;
      const read = (nodeId) => {
        const el = container.querySelector('[data-nl-id="' + nodeId + '"]');
        const first = el ? el.firstElementChild : null;
        const rootRect = el ? el.getBoundingClientRect() : null;
        const firstRect = first ? first.getBoundingClientRect() : null;
        return {
          firstTag: first ? first.tagName : null,
          firstText: first ? first.textContent : null,
          firstHasId: first ? first.hasAttribute("data-nl-id") : null,
          firstClass: first ? first.className : null,
          directText: el ? [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent !== "") : null,
          layoutIds: el ? [...el.children].slice(1).map((k) => k.getAttribute("data-nl-id")) : [],
          childCount: el ? el.children.length - 1 : -1,
          rootVisible: Boolean(rootRect && rootRect.width > 0 && rootRect.height > 0),
          firstVisible: Boolean(firstRect && firstRect.width > 0 && firstRect.height > 0),
        };
      };
      return {
        containers: meta.containers.map((c) => ({ key: c.key, ...read(c.id) })),
        pure: meta.pure.map((p) => ({ key: p.key, ...read(p.id) })),
        domIds: container.querySelectorAll("[data-nl-id]").length,
        storeSize: engine.store.nodes.size,
        counters: engine.counters.faults,
      };
    });
    check(
      "DOM 中的 data-nl-id 数量与 store 一致（内部文字 span 不进 store）",
      initial.domIds === initial.storeSize && initial.storeSize === 15 && initial.counters === 0,
      "domIds=" + initial.domIds + " store=" + initial.storeSize + " faults=" + initial.counters,
    );
    for (const c of CONTAINERS) {
      const s = initial.containers.find((x) => x.key === c.key);
      check(
        c.kind + "：初始文字在首个 span，layout 子节点都在且可见",
        s.firstTag === "SPAN" &&
          s.firstText === c.text &&
          s.firstHasId === false &&
          s.firstClass === "nl-" + c.kind + "__label" &&
          s.directText === false &&
          JSON.stringify(s.layoutIds) === JSON.stringify(c.layout) &&
          s.rootVisible &&
          s.firstVisible,
        JSON.stringify(s),
      );
    }
    for (const p of PURE) {
      const s = initial.pure.find((x) => x.key === p.key);
      check(
        p.kind + "：没有 layout 子节点时仍只显示纯文本",
        s.firstTag === "SPAN" &&
          s.firstText === p.text &&
          s.firstHasId === false &&
          s.directText === false &&
          s.childCount === 0 &&
          s.rootVisible &&
          s.firstVisible,
        JSON.stringify(s),
      );
    }

    const patchedText = await page.evaluate(() => {
      const { engine, container, meta } = window.__composition;
      return meta.containers.map((c) => {
        const root = container.querySelector('[data-nl-id="' + c.id + '"]');
        const span = root.firstElementChild;
        const kids = [...root.children].slice(1);
        engine.patch(c.id, { [c.setKey]: c.text + "（新）" });
        const after = container.querySelector('[data-nl-id="' + c.id + '"]');
        return {
          key: c.key,
          sameRoot: after === root,
          sameSpan: after.firstElementChild === span,
          spanText: span.textContent,
          sameKids:
            kids.length === after.children.length - 1 && kids.every((k, i) => after.children[i + 1] === k),
          layoutIds: [...after.children].slice(1).map((k) => k.getAttribute("data-nl-id")),
          childCount: after.children.length - 1,
        };
      });
    });
    for (const c of CONTAINERS) {
      const s = patchedText.find((x) => x.key === c.key);
      check(
        c.kind + "：patch 文本后根/内部 span/子节点身份与顺序不变",
        s.sameRoot &&
          s.sameSpan &&
          s.spanText === c.text + "（新）" &&
          s.sameKids &&
          s.childCount === c.layout.length &&
          JSON.stringify(s.layoutIds) === JSON.stringify(c.layout),
        JSON.stringify(s),
      );
    }

    const patchedHref = await page.evaluate(() => {
      const { engine, container, meta } = window.__composition;
      const link = meta.containers.find((c) => c.kind === "link");
      const root = container.querySelector('[data-nl-id="' + link.id + '"]');
      const span = root.firstElementChild;
      const kids = [...root.children].slice(1);
      engine.patch(link.id, { "settings.href": "https://example.org/next" });
      const after = container.querySelector('[data-nl-id="' + link.id + '"]');
      return {
        sameRoot: after === root,
        sameSpan: after.firstElementChild === span,
        sameKids:
          kids.length === after.children.length - 1 && kids.every((k, i) => after.children[i + 1] === k),
        href: after.getAttribute("href"),
        spanText: span.textContent,
        layoutIds: [...after.children].slice(1).map((k) => k.getAttribute("data-nl-id")),
        expectedLayout: link.layout,
      };
    });
    check(
      "link：patch href 后文字与 layout 子节点仍在，元素身份不变",
      patchedHref.sameRoot &&
        patchedHref.sameSpan &&
        patchedHref.sameKids &&
        patchedHref.href === "https://example.org/next" &&
        patchedHref.spanText === "链接（新）" &&
        JSON.stringify(patchedHref.layoutIds) === JSON.stringify(patchedHref.expectedLayout),
      JSON.stringify(patchedHref),
    );

    const mutated = await page.evaluate(() => {
      const { engine, container, meta } = window.__composition;
      return meta.containers.map((c) => {
        const root = container.querySelector('[data-nl-id="' + c.id + '"]');
        const span = root.firstElementChild;
        const original = [...root.children].slice(1);
        const firstId = c.layout[0];
        engine.insert(c.id, {
          id: c.addedId,
          kind: "text",
          order: 999,
          settings: { text: "新子节点" },
        });
        const insertIds = [...root.children].slice(1).map((k) => k.getAttribute("data-nl-id"));
        const afterInsertOk =
          root.firstElementChild === span && original.every((el) => el.parentElement === root);
        const added = container.querySelector('[data-nl-id="' + c.addedId + '"]');
        engine.move(c.addedId, c.id, undefined, firstId);
        const moveIds = [...root.children].slice(1).map((k) => k.getAttribute("data-nl-id"));
        const moveOk =
          root.firstElementChild === span &&
          root.children[1] === added &&
          original.every((el) => el.parentElement === root);
        engine.remove(firstId);
        const removeIds = [...root.children].slice(1).map((k) => k.getAttribute("data-nl-id"));
        const removeOk =
          root.firstElementChild === span &&
          root.children[1] === added &&
          span.textContent === c.text + "（新）" &&
          container.querySelector('[data-nl-id="' + firstId + '"]') === null;
        return {
          key: c.key,
          afterInsertOk,
          insertIds,
          moveOk,
          moveIds,
          removeOk,
          removeIds,
          addedOk: Boolean(added && added.parentElement === root && added.textContent === "新子节点"),
        };
      });
    });
    for (const c of CONTAINERS) {
      const s = mutated.find((x) => x.key === c.key);
      check(
        c.kind + "：增/移/删子节点后文字始终在首位，子节点元素复用",
        s.afterInsertOk &&
          JSON.stringify(s.insertIds) === JSON.stringify([...c.layout, c.addedId]) &&
          s.moveOk &&
          JSON.stringify(s.moveIds) === JSON.stringify([c.addedId, ...c.layout]) &&
          s.removeOk &&
          JSON.stringify(s.removeIds) === JSON.stringify([c.addedId, ...c.layout.slice(1)]) &&
          s.addedOk,
        JSON.stringify(s),
      );
    }

    const emptied = await page.evaluate(() => {
      const { engine, container, meta } = window.__composition;
      return meta.containers.map((c) => {
        const root = container.querySelector('[data-nl-id="' + c.id + '"]');
        const span = root.firstElementChild;
        const kids = [...root.children].slice(1);
        const beforeIds = kids.map((k) => k.getAttribute("data-nl-id"));
        engine.patch(c.id, { [c.setKey]: "" });
        const after = container.querySelector('[data-nl-id="' + c.id + '"]');
        return {
          key: c.key,
          sameRoot: after === root,
          sameSpan: after.firstElementChild === span,
          spanText: span.textContent,
          sameKids:
            kids.length === after.children.length - 1 && kids.every((k, i) => after.children[i + 1] === k),
          beforeIds,
          afterIds: [...after.children].slice(1).map((k) => k.getAttribute("data-nl-id")),
          childCount: after.children.length - 1,
        };
      });
    });
    for (const c of CONTAINERS) {
      const s = emptied.find((x) => x.key === c.key);
      check(
        c.kind + "：空文本后内部 span 与 layout 子节点仍在",
        s.sameRoot &&
          s.sameSpan &&
          s.spanText === "" &&
          s.sameKids &&
          s.childCount === c.layout.length &&
          JSON.stringify(s.afterIds) === JSON.stringify(s.beforeIds),
        JSON.stringify(s),
      );
    }

    await page.addStyleTag({ url: base + "/packages/components-basic/styles/basic.css" });

    const card = await page.evaluate(async () => {
      const { Engine, DomHost } = await import("/packages/engine/dist/index.js");
      const { basicKinds } = await import("/packages/components-basic/dist/index.js");
      const nid = (n) => n.toString(16).padStart(16, "0");
      const root = document.createElement("div");
      root.id = "card-composition-root";
      document.body.append(root);
      const host = new DomHost();
      const faults = [];
      const engine = new Engine({
        host,
        container: root,
        kinds: basicKinds,
        onFault: (e) => faults.push(e.name + ": " + e.message),
      });
      engine.install({
        schema: "nlframework.tree/1",
        version: 1,
        data: {},
        root: {
          id: nid(1),
          kind: "column",
          order: 0,
          layout: [
            {
              id: nid(2),
              kind: "card",
              order: 10,
              settings: { title: "标题", meta: "12:30", text: "正文" },
              layout: [
                { id: "000000000000000a", kind: "text", order: 10, settings: { text: "甲" } },
                { id: "000000000000000b", kind: "text", order: 20, settings: { text: "乙" } },
              ],
            },
            { id: nid(3), kind: "card", order: 20, settings: { title: "空正文" } },
          ],
        },
      });

      const bodyOf = (node) => root.querySelector('[data-nl-id="' + node + '"]').children[1];
      const snap = (node) => {
        const body = bodyOf(node);
        return { body, children: [...body.children] };
      };
      const s = snap(nid(2));
      const textSpan = s.children[0];
      const layoutChildren = s.children.slice(1);
      const initial = {
        spanClass: textSpan && textSpan.className,
        spanText: textSpan && textSpan.textContent,
        layoutIds: layoutChildren.map((el) => el.getAttribute("data-nl-id")),
        bodyDirectText: [...s.body.childNodes].some((n) => n.nodeType === 3 && n.textContent !== ""),
      };

      engine.patch(nid(2), { "settings.title": "新标题", "settings.text": "新正文" });
      const p = snap(nid(2));
      const patched = {
        sameBody: p.body === s.body,
        sameSpan: p.children[0] === textSpan,
        sameKids:
          layoutChildren.length === p.children.length - 1 &&
          layoutChildren.every((el, i) => p.children[i + 1] === el),
        spanText: textSpan.textContent,
        titleText: root.querySelector('[data-nl-id="' + nid(2) + '"] .nl-card__title').textContent,
        layoutIds: p.children.slice(1).map((el) => el.getAttribute("data-nl-id")),
      };

      engine.patch(nid(2), { "settings.text": "" });
      const c = snap(nid(2));
      const cleared = {
        sameKids:
          layoutChildren.length === c.children.length &&
          layoutChildren.every((el, i) => c.children[i] === el),
        hasTextSpan: c.children.some((el) => el.className === "nl-card__text"),
      };

      engine.patch(nid(2), { "settings.text": "写回" });
      const r = snap(nid(2));
      const restored = {
        firstClass: r.children[0] && r.children[0].className,
        firstText: r.children[0] && r.children[0].textContent,
        sameKids:
          layoutChildren.length === r.children.length - 1 &&
          layoutChildren.every((el, i) => r.children[i + 1] === el),
      };

      const emptyBody = bodyOf(nid(3));
      const before = { children: emptyBody.children.length, display: getComputedStyle(emptyBody).display };
      engine.patch(nid(3), { "settings.text": "有正文了" });
      const after = {
        children: emptyBody.children.length,
        display: getComputedStyle(emptyBody).display,
        firstClass: emptyBody.firstElementChild && emptyBody.firstElementChild.className,
        text: emptyBody.textContent,
      };
      engine.patch(nid(3), { "settings.text": "" });
      const again = { children: emptyBody.children.length, display: getComputedStyle(emptyBody).display };

      return {
        faults: [...faults],
        counters: engine.counters.faults,
        initial,
        patched,
        cleared,
        restored,
        before,
        after,
        again,
      };
    });

    check(
      "card：初始正文在 span，layout 子节点都在",
      card.initial.spanClass === "nl-card__text" &&
        card.initial.spanText === "正文" &&
        card.initial.bodyDirectText === false &&
        JSON.stringify(card.initial.layoutIds) === JSON.stringify(["000000000000000a", "000000000000000b"]),
      JSON.stringify(card.initial),
    );
    check(
      "card：patch 文本后正文 span/layout 子节点身份与顺序不变",
      card.patched.sameBody &&
        card.patched.sameSpan &&
        card.patched.sameKids &&
        card.patched.spanText === "新正文" &&
        card.patched.titleText === "新标题" &&
        JSON.stringify(card.patched.layoutIds) === JSON.stringify(["000000000000000a", "000000000000000b"]),
      JSON.stringify(card.patched),
    );
    check(
      "card：清空正文后文字 span 摘掉，layout 子节点仍在",
      card.cleared.sameKids && !card.cleared.hasTextSpan,
      JSON.stringify(card.cleared),
    );
    check(
      "card：写回正文时文字 span 回到最前，子节点仍复用",
      card.restored.firstClass === "nl-card__text" &&
        card.restored.firstText === "写回" &&
        card.restored.sameKids,
      JSON.stringify(card.restored),
    );
    check(
      "card：正文空且没有子节点时 body 被 :empty 隐藏",
      card.before.children === 0 && card.before.display === "none",
      JSON.stringify(card.before),
    );
    check(
      "card：写回正文后 body 显示，清空后再次隐藏",
      card.after.children === 1 &&
        card.after.display !== "none" &&
        card.after.firstClass === "nl-card__text" &&
        card.after.text === "有正文了" &&
        card.again.children === 0 &&
        card.again.display === "none",
      JSON.stringify({ after: card.after, again: card.again }),
    );
    check(
      "card：全流程无 fault",
      card.faults.length === 0 && card.counters === 0,
      JSON.stringify(card.faults),
    );

    const final = await page.evaluate(() => ({
      faults: [...window.__composition.faults],
      counters: window.__composition.engine.counters.faults,
    }));
    check(
      "全流程无 fault",
      final.faults.length === 0 && final.counters === 0,
      "faults=" + final.faults.join(" | ") + " counters=" + final.counters,
    );
    check("页面加载与交互无 console/page 错误", errors.length === 0, errors.join(" | "));
  });
});
