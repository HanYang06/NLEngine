import {
  Engine,
  DomHost,
  bindEvents,
  observeResize,
  observeViewport,
} from "../../packages/engine/dist/index.js";
import { basicKinds } from "../../packages/components-basic/dist/index.js";
import { Sdk } from "../../packages/sdk-ts/dist/index.js";
import { createThemeController, defineTheme } from "../../packages/theme/dist/index.js";

/**
 * 这个 demo 里没有一行手写 JSON。
 * 树是 SDK 摆出来的，更新是 SDK 发的消息，事件是引擎推回来的。
 * 要把引擎搬到远端，只需要把下面 connect 的那条线换成 WebSocket。
 */

const host = new DomHost();
const container = document.getElementById("app");
const status = document.getElementById("status");

const sdk = new Sdk();
const engine = new Engine({ host, container, kinds: basicKinds });
const theme = createThemeController({
  themes: [
    defineTheme({ name: "dark", label: "深色", href: "/packages/theme/styles/themes/dark.css" }),
    defineTheme({ name: "light", label: "浅色", href: "/packages/theme/styles/themes/light.css" }),
  ],
  defaultTheme: "dark",
});

// 通道：同进程直连。换成 WebSocket 就是远程驱动
sdk.connect((m) => engine.receive(m));
engine.onOutbound((m) => sdk.receive(m));

let feed = [
  { id: "a", title: "把树编译成一个具体的东西", meta: "08:12" },
  { id: "b", title: "列表不该进结构，该进数据", meta: "08:20" },
  { id: "c", title: "换页不重建", meta: "08:31" },
];
let seq = 0;
let pointerCount = 0;
let geometryCount = 0;
let pages = { home: null, notes: null, big: null };

const BIG_TOTAL = 50000;
const BIG_ROW = 40;
const bigItem = (i) => ({ id: "i" + i, title: "第 " + (i + 1) + " 条", meta: String(i + 1) });
const bigWindow = (offset) => {
  const start = Math.max(0, Math.floor(offset / BIG_ROW) - 3);
  const end = Math.min(BIG_TOTAL, start + Math.ceil(720 / BIG_ROW) + 6);
  return {
    total: BIG_TOTAL,
    offset: start,
    items: Array.from({ length: end - start }, (_, k) => bigItem(start + k)),
  };
};

function buildDoc() {
  const cardTemplate = sdk.node("card", {
    order: 0,
    bind: { title: "item.title", meta: "item.meta" },
    on: { pointerdown: "action.pointer", click: "action.open" },
  });

  const homeTitle = sdk.node("text", { order: 10, text: "最近的想法", kind: "title" });
  const tabLabels = ["全部", "未读", "归档"];
  const tabNodes = tabLabels.map((label, index) =>
    sdk.node("tab", {
      order: (index + 1) * 10,
      label,
      selected: index === 0,
      on: { click: "action.tab" },
    }),
  );
  const tabs = sdk.node("tabs", { order: 15, layout: tabNodes });
  const tabPanel = sdk.node("text", { order: 16, text: "全部", kind: "muted" });
  const pointerInfo = sdk.node("text", {
    order: 17,
    text: "pointerdown：0 次",
    kind: "muted",
    a11y: { live: "polite" },
  });
  const btnOpenModal = sdk.node("button", {
    order: 30,
    text: "打开对话框",
    on: { click: "action.openModal" },
  });
  const homeList = sdk.node("list", {
    order: 20,
    collection: sdk.collection({ source: "ideas.feed", key: "id", templates: { item: cardTemplate } }),
  });
  const home = sdk.node("column", {
    order: 10,
    class: "grow",
    slot: { gap: 10 },
    layout: [homeTitle, tabs, tabPanel, pointerInfo, homeList, btnOpenModal],
  });

  const notesTitle = sdk.node("text", { order: 10, text: "笔记", kind: "title" });
  const notesBody = sdk.node("text", {
    order: 20,
    text: "这里换了一棵树，上面那页的列表元素没有被销毁。",
    kind: "muted",
  });
  const demoText = sdk.node("text", {
    order: 30,
    text: "这行可以被 replace / move",
    kind: "muted",
  });
  const removeMe = sdk.node("text", { order: 40, text: "点 remove 我会消失", kind: "muted" });
  const btnReplace = sdk.node("button", {
    order: 50,
    text: "replace 这行",
    on: { click: "action.replace" },
  });
  const btnRemove = sdk.node("button", {
    order: 60,
    text: "remove 上面那行",
    on: { click: "action.remove" },
  });
  const btnMove = sdk.node("button", {
    order: 70,
    text: "move 到最上面",
    on: { click: "action.move" },
  });
  const sourceInput = sdk.node("input", {
    order: 45,
    placeholder: "输入会写进 data",
    value: "",
    on: { input: "action.label" },
  });
  const boundInput = sdk.node("input", {
    order: 46,
    placeholder: "受控：value 来自 data",
    value: "",
    bind: { value: "notes.label" },
  });
  const notes = sdk.node("column", {
    order: 20,
    class: "grow",
    slot: { gap: 10 },
    layout: [
      notesTitle,
      notesBody,
      demoText,
      removeMe,
      sourceInput,
      boundInput,
      btnReplace,
      btnRemove,
      btnMove,
    ],
  });

  pages = { home: home.id, notes: notes.id };

  const bigTitle = sdk.node("text", { order: 10, text: "五万条，只渲染看得见的那些", kind: "title" });
  const bigScroller = sdk.node("column", {
    order: 20,
    class: "grow",
    slot: { scroll: "y", gap: 0 },
    layout: [
      sdk.node("list", {
        order: 10,
        collection: sdk.collection({
          source: "big",
          key: "id",
          window: { itemHeight: 40 },
          templates: {
            item: sdk.node("item", {
              order: 0,
              class: "row40",
              bind: { title: "item.title", meta: "item.meta" },
            }),
          },
        }),
      }),
    ],
  });
  const big = sdk.node("column", {
    order: 30,
    class: "grow",
    slot: { gap: 10 },
    layout: [bigTitle, bigScroller],
  });
  pages.big = big.id;

  const stage = sdk.node("column", { order: 20, class: "grow", layout: [home, notes, big] });

  const modalBody = sdk.node("column", {
    order: 0,
    slot: { gap: 10 },
    layout: [
      sdk.node("text", {
        order: 10,
        text: "Tab 在框内循环，Esc 关闭；关掉之后焦点回到「打开对话框」。",
        kind: "muted",
      }),
      sdk.node("button", { order: 20, text: "关闭", on: { click: "action.closeModal" } }),
    ],
  });
  const modal = sdk.node("modal", {
    order: 30,
    open: false,
    a11y: { label: "示例对话框" },
    on: { keydown: "action.escape" },
    layout: [modalBody],
  });

  const btnHome = sdk.node("button", {
    order: 10,
    class: "is-active",
    text: "首页",
    on: { click: "action.home" },
  });
  const btnNotes = sdk.node("button", { order: 20, text: "笔记", on: { click: "action.notes" } });
  const btnAdd = sdk.node("button", { order: 30, text: "+ 新增一条", on: { click: "action.add" } });
  const btnBig = sdk.node("button", { order: 40, text: "大数据", on: { click: "action.big" } });
  const btnTheme = sdk.node("button", { order: 50, text: "浅色", on: { click: "action.theme" } });

  const nav = sdk.node("column", {
    order: 10,
    class: "pad",
    slot: { size: { width: 220 }, gap: 4 },
    layout: [btnHome, btnNotes, btnAdd, btnBig, btnTheme],
  });

  const search = sdk.node("input", {
    order: 10,
    placeholder: "搜索…",
    value: "",
    on: { input: "action.search" },
  });

  const blockedInput = sdk.node("input", {
    order: 15,
    placeholder: "受控：敲字被 prevent 拦住",
    value: "",
    on: { keydown: { action: "action.block", prevent: true } },
  });

  const main = sdk.node("column", {
    order: 20,
    class: "pad grow",
    slot: { gap: 12 },
    layout: [search, blockedInput, stage],
  });

  const root = sdk.node("app", { order: 0, layout: [nav, main, modal] });

  return {
    doc: sdk.document(root, {
      pages: [
        { id: home.id, title: "首页", route: "/" },
        { id: notes.id, title: "笔记", route: "/notes" },
        { id: big.id, title: "大数据", route: "/big" },
      ],
      active: home.id,
      data: { ideas: { feed, query: "" }, big: bigWindow(0), notes: { label: "" } },
    }),
    btnHome,
    btnNotes,
    btnTheme,
    scroller: bigScroller.id,
    modal,
    tabLabels,
    tabNodes,
    tabPanel,
    pointerInfo,
    demoText,
    removeMe,
    notesTitle,
  };
}

const built = buildDoc();

function mark(node, on) {
  sdk.patch(node.id, { class: on ? "is-active" : "" });
}

sdk.onEvent((e) => {
  switch (e.action) {
    case "action.home":
      sdk.activate(pages.home);
      mark(built.btnHome, true);
      mark(built.btnNotes, false);
      break;
    case "action.notes":
      sdk.activate(pages.notes);
      mark(built.btnNotes, true);
      mark(built.btnHome, false);
      break;
    case "action.big":
      sdk.activate(pages.big);
      mark(built.btnHome, false);
      mark(built.btnNotes, false);
      break;
    case "action.theme":
      void theme.set(theme.current === "dark" ? "light" : "dark");
      break;
    case "action.openModal":
      sdk.patch(built.modal.id, { "settings.open": true });
      break;
    case "action.closeModal":
      sdk.patch(built.modal.id, { "settings.open": false });
      break;
    case "action.escape":
      if (e.value === "Escape") sdk.patch(built.modal.id, { "settings.open": false });
      break;
    case "action.tab": {
      const index = built.tabNodes.findIndex((node) => node.id === e.nodeId);
      if (index < 0) break;
      built.tabNodes.forEach((node, i) => sdk.patch(node.id, { "settings.selected": i === index }));
      sdk.patch(built.tabPanel.id, { "settings.text": built.tabLabels[index] });
      break;
    }
    case "action.pointer":
      pointerCount += 1;
      sdk.patch(built.pointerInfo.id, {
        "settings.text": "pointerdown：" + pointerCount + " 次",
      });
      break;
    case "action.replace": {
      // 局部树 / 单节点：同一个 id，只换内容
      const next = sdk.text({ text: "被 replace 于 " + new Date().toLocaleTimeString(), kind: "muted" });
      next.id = built.demoText.id;
      sdk.replace(built.demoText.id, next);
      break;
    }
    case "action.remove":
      sdk.remove(built.removeMe.id);
      break;
    case "action.move":
      sdk.move(built.demoText.id, pages.notes, undefined, built.notesTitle.id);
      break;
    case "action.label":
      sdk.data({ notes: { label: e.value ?? "" } });
      break;
    case "action.add":
      feed = [{ id: "n" + ++seq, title: "新的一条 #" + seq, meta: "刚刚" }, ...feed];
      sdk.data({ ideas: { feed } });
      break;
    case "action.search": {
      const q = (e.value ?? "").trim().toLowerCase();
      const shown = q ? feed.filter((i) => i.title.toLowerCase().includes(q)) : feed;
      sdk.data({ ideas: { feed: shown } });
      break;
    }
  }
  render();
});

let lastOffset = -1;
sdk.onGeometry((g) => {
  geometryCount += 1;
  render();
  if (g.nodeId !== built.scroller) return;
  const offset = Math.floor(g.y / BIG_ROW) * BIG_ROW;
  if (offset === lastOffset) return;
  lastOffset = offset;
  sdk.data({ big: bigWindow(offset) });
});

sdk.onFault((code, message) => {
  status.textContent = "出错 " + code + "：" + message;
});

sdk.install(built.doc);
bindEvents(container, engine, host);
observeResize(container, engine);
observeViewport(engine);
theme.onChange((name) => {
  sdk.patch(built.btnTheme.id, { "settings.text": name === "dark" ? "浅色" : "深色" });
  render();
});
void theme.start();
render();

function render() {
  const counters = engine.counters;
  status.textContent =
    "v" +
    sdk.version +
    " · 已创建元素 " +
    host.created +
    " · 树里节点 " +
    engine.store.nodes.size +
    " · fault " +
    counters.faults +
    " · resync " +
    counters.resyncs +
    " · geo " +
    geometryCount;
}
