import { gotoRetry, openPage, runScript, withServer } from "./e2e.mjs";

const id = (n) => n.toString(16).padStart(16, "0");

// 与单测同一组场景：四类文本 kind 都带 layout 子节点，另有无子节点的纯文本对照。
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
