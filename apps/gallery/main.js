import { Engine, DomHost, bindEvents, defaultKinds } from "../../packages/engine/dist/index.js";
import { basicKinds } from "../../packages/components-basic/dist/index.js";
import { createThemeController, defineTheme } from "../../packages/theme/dist/index.js";

const ALL_KINDS = { ...defaultKinds, ...basicKinds };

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
  },
  modal: { open: false },
  tabs: {},
  tab: { label: "标签页", selected: true },
  row: { spread: true },
};

let seq = 0;
const nid = () => (++seq).toString(16).padStart(16, "0");

// 容器类组件塞几个孩子，不然展台上是空的
const CONTAINER_CHILDREN = new Set(["column", "row", "list", "split", "panel", "modal", "tabs"]);
const kids = () =>
  ["第一项", "第二项"].map((t, i) => ({ id: nid(), kind: "text", order: i * 10, settings: { text: t } }));

function build() {
  const rootId = nid();
  const cells = [];

  for (const kind of Object.keys(ALL_KINDS)) {
    if (kind === "app") continue;
    const name = nid();
    const cell = nid();
    cells.push({
      id: cell,
      kind: "column",
      order: cells.length * 10,
      class: "gallery-cell",
      layout: [
        { id: name, kind: "text", order: 0, class: "gallery-name", settings: { text: kind, kind: "label" } },
        {
          id: nid(),
          kind,
          order: 10,
          settings: SAMPLES[kind] ?? {},
          layout: CONTAINER_CHILDREN.has(kind) ? kids() : [],
        },
      ],
    });
  }

  return {
    schema: "nlengine.tree/1",
    version: 1,
    root: {
      id: rootId,
      kind: "app",
      order: 0,
      layout: [
        {
          id: nid(),
          kind: "column",
          order: 10,
          class: "gallery-scroll",
          slot: { size: { width: "100%" }, gap: 12 },
          layout: [
            {
              id: nid(),
              kind: "text",
              order: 0,
              settings: {
                text: "组件展台 · " + Object.keys(ALL_KINDS).length + " 个 kind",
                kind: "title",
              },
            },
            { id: nid(), kind: "column", order: 10, class: "gallery-grid", layout: cells },
          ],
        },
      ],
    },
    data: {},
  };
}

const doc = build();
const engine = new Engine({ host, container, kinds: basicKinds });
engine.install(doc);
bindEvents(container, engine);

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
