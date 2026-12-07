import { Engine, DomHost, bindEvents, defaultKinds } from "../../packages/engine/dist/index.js";

const host = new DomHost();
const container = document.getElementById("app");

// 每个组件的样例参数：字段必须来自 kinds.json 的契约
const SAMPLES = {
  text: { text: "一段正文文字", kind: "body" },
  button: { text: "主要按钮", variant: "primary" },
  card: { title: "卡片标题", meta: "12:30", text: "卡片正文，可以放摘要。" },
  item: { title: "列表条目", meta: "刚刚" },
  input: { placeholder: "普通输入框", value: "" },
  row: { spread: true },
};

let seq = 0;
const nid = () => (++seq).toString(16).padStart(16, "0");

// 容器类组件塞几个孩子，不然展台上是空的
const CONTAINER_CHILDREN = new Set(["column", "row", "list", "split", "panel"]);
const kids = () =>
  ["第一项", "第二项"].map((t, i) => ({ id: nid(), kind: "text", order: i * 10, settings: { text: t } }));

function build() {
  const rootId = nid();
  const cells = [];

  for (const kind of Object.keys(defaultKinds)) {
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
    schema: "dendro.tree/1",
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
                text: "组件展台 · " + Object.keys(defaultKinds).length + " 个 kind",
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
const engine = new Engine({ host, container });
engine.install(doc);
bindEvents(container, engine);

// 滚动容器
const scroll = container.querySelector(".gallery-scroll");
if (scroll) scroll.style.overflowY = "auto";
