import {
  Engine,
  DomHost,
  bindEvents,
  observeResize,
  observeViewport,
} from "../../packages/engine/dist/index.js";
import { basicKinds } from "../../packages/components-basic/dist/index.js";
import {
  Sdk,
  bindDocumentHead,
  bindRouteTransitions,
  bindRouterHistory,
  createApp,
  defineComponent,
  definePage,
} from "../../packages/sdk-ts/dist/index.js";
import { createThemeController, defineTheme } from "../../packages/theme/dist/index.js";

/**
 * 高层层的 dogfood：这个示例只用 createApp + Router + Handle 搭，不手写消息。
 * 换页只发 activate，元素由引擎收着复用；数据更新只发 data。
 */

const host = new DomHost();
const container = document.getElementById("app");
const status = document.getElementById("status");
const engine = new Engine({ host, container, kinds: basicKinds });
const sdk = new Sdk();
sdk.connect((m) => engine.receive(m));
engine.onOutbound((m) => sdk.receive(m));

const theme = createThemeController({
  themes: [
    defineTheme({ name: "dark", label: "深色", href: "/packages/theme/styles/themes/dark.css" }),
    defineTheme({ name: "light", label: "浅色", href: "/packages/theme/styles/themes/light.css" }),
  ],
  defaultTheme: "dark",
});

let seq = 0;
let items = [
  { id: "a", title: "把高层层用起来", meta: "09:10" },
  { id: "b", title: "换页不重建元素", meta: "09:20" },
  { id: "c", title: "导航只是 activate", meta: "09:31" },
];

const itemTemplate = sdk.node("item", {
  order: 0,
  bind: { title: "item.title", meta: "item.meta" },
});

const Inbox = defineComponent({
  name: "notes/inbox",
  create(ui) {
    const root = ui.column({ class: "page grow", slot: { gap: 10 } });
    ui.text({ text: "收件箱", kind: "title", a11y: { role: "heading", level: 1 } }).addTo(root);
    ui.list({
      class: "grow",
      collection: sdk.collection({ source: "notes.items", key: "id", templates: { item: itemTemplate } }),
    }).addTo(root);
    ui.button({ text: "+ 新增一条", on: { click: "action.add" } }).addTo(root);
    return root;
  },
});

const Settings = defineComponent({
  name: "notes/settings",
  create(ui) {
    const root = ui.column({ class: "page grow", slot: { gap: 10 } });
    ui.text({ text: "设置", kind: "title", a11y: { role: "heading", level: 1 } }).addTo(root);
    ui.text({ class: "hint", text: "", bind: { text: "notes.name" } }).addTo(root);
    ui.input({
      placeholder: "你的名字",
      value: "",
      on: { input: "action.rename" },
    }).addTo(root);
    ui.text({
      text: "这一页也是组件定义：换回来元素还是原来那批。",
      kind: "muted",
      class: "hint",
    }).addTo(root);
    return root;
  },
});

const Shell = defineComponent({
  name: "notes/shell",
  create(ui) {
    const root = ui.row({ class: "shell grow" });
    const nav = ui.column({ class: "nav", slot: { gap: 4 } }).addTo(root);
    const outlet = ui.column({ class: "outlet grow" }).addTo(root);
    return Object.assign(root, { nav, outlet });
  },
});

const InboxPage = definePage({
  name: "notes/inbox",
  path: "/",
  component: Inbox,
  head: { title: "收件箱 · NL Notes", description: "查看收件箱里最近的想法。" },
});
const SettingsPage = definePage({
  name: "notes/settings",
  path: "/settings",
  component: Settings,
  head: { title: "设置 · NL Notes", description: "修改设置中的名字。" },
});

const app = createApp({ sdk, shell: Shell, routes: [InboxPage, SettingsPage] });

const navInbox = app.ui
  .button({ class: "nav-btn is-active", text: "收件箱", on: { click: "nav.inbox" } })
  .addTo(app.shell.nav);
const navSettings = app.ui
  .button({ class: "nav-btn", text: "设置", on: { click: "nav.settings" } })
  .addTo(app.shell.nav);

function paintNav(page) {
  navInbox.set({ class: page === "notes/inbox" ? "nav-btn is-active" : "nav-btn" });
  navSettings.set({ class: page === "notes/settings" ? "nav-btn is-active" : "nav-btn" });
}

app.router.onChange((state) => {
  paintNav(state?.page.name ?? "");
  render();
});

sdk.onEvent((e) => {
  switch (e.action) {
    case "nav.inbox":
      void app.go("notes/inbox");
      break;
    case "nav.settings":
      void app.go("notes/settings");
      break;
    case "action.add":
      items = [{ id: "n" + ++seq, title: "新的一条 #" + seq, meta: "刚刚" }, ...items];
      sdk.data({ notes: { items } });
      break;
    case "action.rename":
      sdk.data({ notes: { name: e.value ?? "" } });
      break;
  }
  render();
});

sdk.onFault((code, message) => {
  status.textContent = "出错 " + code + "：" + message;
});

sdk.data({ notes: { items, name: "还没起名字" } });
bindEvents(container, engine, host);
observeResize(container, engine);
observeViewport(engine);
bindDocumentHead(app.router, document);
bindRouteTransitions(app.router, window);
bindRouterHistory(app.router, window, { mode: "hash" });
void theme.start();
render();

function render() {
  status.textContent =
    "v" +
    sdk.version +
    " · 节点 " +
    engine.store.nodes.size +
    " · 路由 " +
    (app.router.current?.page.name ?? "-") +
    " · 已创建元素 " +
    host.created;
}
