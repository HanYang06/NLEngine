import {
  Engine,
  DomHost,
  bindEvents,
  defaultKinds,
  observeResize,
  observeViewport,
} from "../../packages/engine/dist/index.js";
import { basicKinds } from "../../packages/components-basic/dist/index.js";
import { Sdk } from "../../packages/sdk-ts/dist/index.js";
import { createThemeController, defineTheme } from "../../packages/theme/dist/index.js";

const ALL_KINDS = { ...defaultKinds, ...basicKinds };
const sdk = new Sdk();

const host = new DomHost();
const container = document.getElementById("app");

// 每个组件的样例参数：字段必须来自 kinds.json 的契约
const SAMPLES = {
  text: { text: "一段正文文字", kind: "body" },
  button: { text: "主要按钮", variant: "primary" },
  card: { title: "卡片标题", meta: "12:30", text: "卡片正文，可以放摘要。" },
  item: { title: "列表条目", meta: "刚刚" },
  input: { placeholder: "普通输入框", value: "" },
  textarea: { placeholder: "多行输入", value: "", rows: 3 },
  checkbox: { label: "记住我", checked: true },
  select: {
    value: "b",
    options: [
      { value: "a", label: "选项 A" },
      { value: "b", label: "选项 B" },
    ],
    a11y: { label: "选项示例" },
  },
  modal: { open: false },
  tabs: {},
  tab: { label: "标签页", selected: true },
  row: { spread: true },
  image: {
    src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='48'%3E%3Crect width='80' height='48' fill='%233b82f6'/%3E%3C/svg%3E",
    alt: "示例图",
    fit: "contain",
  },
  link: { text: "NLFramework", href: "#" },
  radio: {
    label: "选择一项",
    value: "a",
    options: [
      { value: "a", label: "选项 A" },
      { value: "b", label: "选项 B" },
    ],
  },
  spinner: { label: "加载中" },
  table: {
    caption: "成员",
    columns: [
      { value: "name", label: "姓名" },
      { value: "role", label: "角色" },
    ],
    rows: [
      ["Ada", "维护"],
      ["Lin", "QA"],
    ],
  },
  date: { label: "截止日期", value: "2026-12-20", min: "2026-01-01", max: "2027-01-01", name: "due" },
  popover: { label: "筛选" },
  drawer: { title: "设置抽屉", side: "end" },
  toast: { text: "已保存", tone: "success" },
  skeleton: { variant: "text", lines: 3, animated: true },
};

// 容器类组件塞几个孩子，不然展台上是空的
const CONTAINER_CHILDREN = new Set(["column", "row", "list", "split", "panel", "modal", "tabs", "popover"]);
const kids = () => ["第一项", "第二项"].map((text, index) => sdk.text({ order: index * 10, text }));
const tabKids = () => [
  sdk.tab({ order: 10, label: "标签页", selected: true }),
  sdk.tab({ order: 20, label: "另一个", selected: false }),
];

// 和 demo 一样：树由 SDK 摆出来，没有一行手写 JSON
function build() {
  const cells = [];
  for (const kind of Object.keys(ALL_KINDS)) {
    if (kind === "app") continue;
    const sample = SAMPLES[kind] ?? {};
    const child = sdk.node(kind, {
      order: 10,
      ...sample,
      layout: kind === "tabs" ? tabKids() : CONTAINER_CHILDREN.has(kind) ? kids() : [],
    });
    // tab 必须有 tablist 父级：单独展出的 tab 样例也放进一个 tablist 里。
    const shown = kind === "tab" ? sdk.tabs({ order: 10, layout: [child] }) : child;
    cells.push(
      sdk.column({
        order: cells.length * 10,
        class: "gallery-cell",
        layout: [sdk.text({ order: 0, class: "gallery-name", text: kind, kind: "label" }), shown],
      }),
    );
  }

  const root = sdk.app({
    order: 0,
    layout: [
      sdk.column({
        order: 10,
        class: "gallery-scroll",
        slot: { size: { width: "100%" }, gap: 12 },
        layout: [
          sdk.text({
            order: 0,
            text: "组件展台 · " + Object.keys(ALL_KINDS).length + " 个 kind",
            kind: "title",
          }),
          sdk.column({ order: 10, class: "gallery-grid", layout: cells }),
        ],
      }),
    ],
  });

  return sdk.document(root, { pages: [], active: "", data: {} });
}

const doc = build();
document.documentElement.dataset.galleryKinds = String(Object.keys(ALL_KINDS).length);

const engine = new Engine({ host, container, kinds: basicKinds });
engine.install(doc);
bindEvents(container, engine, host);
observeResize(container, engine);
observeViewport(engine);

const theme = createThemeController({
  themes: [
    defineTheme({ name: "dark", label: "深色", href: "/packages/theme/styles/themes/dark.css" }),
    defineTheme({ name: "light", label: "浅色", href: "/packages/theme/styles/themes/light.css" }),
  ],
  defaultTheme: "dark",
});
const themeToggle = document.getElementById("theme-toggle");
theme.onChange((name) => {
  if (themeToggle) themeToggle.textContent = name === "dark" ? "浅色" : "深色";
});
themeToggle?.addEventListener("click", () => {
  void theme.set(theme.current === "dark" ? "light" : "dark");
});
void theme.start();

// 滚动容器
const scroll = container.querySelector(".gallery-scroll");
if (scroll) scroll.style.overflowY = "auto";
