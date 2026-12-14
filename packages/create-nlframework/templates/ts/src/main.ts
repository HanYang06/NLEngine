import "@nlframework/engine/styles.css";
import "@nlframework/components-basic/styles.css";
import "@nlframework/sdk/styles.css";
import "@nlframework/theme/themes/light.css";
import "./style.css";

import { bindEvents, DomHost, Engine, observeResize, observeViewport } from "@nlframework/engine";
import { basicKinds } from "@nlframework/components-basic";
import { Sdk } from "@nlframework/sdk";

const container = document.getElementById("app");
if (!container) throw new Error('index.html 缺少 <div id="app">');

const host = new DomHost();
const engine = new Engine({ host, container, kinds: basicKinds });
const sdk = new Sdk();

// 同进程直连：SDK 把消息交给引擎，引擎把事件与回流交回 SDK。
sdk.connect((message) => engine.receive(message));
engine.onOutbound((message) => sdk.receive(message));

let todos = [
  { id: "t1", title: "读一遍生成的 src/main.js" },
  { id: "t2", title: "加一条、再点「清空」" },
];
let nextId = 3;
let draft = "";

const input = sdk.node("input", {
  order: 10,
  class: "grow",
  placeholder: "要做什么？回车或点「添加」",
  value: "",
  on: { input: "action.draft", keydown: "action.enter" },
});
const addButton = sdk.node("button", {
  order: 20,
  text: "添加",
  on: { click: "action.add" },
});
const clearButton = sdk.node("button", {
  order: 30,
  text: "清空",
  on: { click: "action.clear" },
});
const list = sdk.node("list", {
  order: 30,
  class: "todo-list",
  collection: sdk.collection({
    source: "todos.items",
    key: "id",
    templates: {
      item: sdk.node("item", {
        order: 0,
        class: "todo-item",
        bind: { title: "item.title" },
      }),
    },
  }),
});
const count = sdk.node("text", {
  order: 40,
  kind: "muted",
  text: "共 " + todos.length + " 项",
});

const root = sdk.node("app", {
  order: 0,
  layout: [
    sdk.node("column", {
      order: 10,
      class: "page",
      slot: { gap: 14 },
      layout: [
        sdk.node("text", { order: 0, text: "NLFramework 起步", kind: "title" }),
        sdk.node("text", {
          order: 5,
          kind: "muted",
          text: "树在 JavaScript 里搭出来，DOM 由引擎更新。改改输入框、加一条、再清空试试。",
        }),
        sdk.node("row", {
          order: 10,
          class: "todo-form",
          slot: { gap: 8 },
          layout: [input, addButton, clearButton],
        }),
        list,
        count,
      ],
    }),
  ],
});

const doc = sdk.document(root, { data: { todos: { items: todos } } });
sdk.install(doc);
bindEvents(container, engine, host);
observeResize(container, engine);
observeViewport(engine);

sdk.onFault((code, message) => console.error("[NLFramework] " + code + "：" + message));

function updateCount() {
  sdk.patch(count.id, { "settings.text": "共 " + todos.length + " 项" });
}

function addTodo() {
  const title = draft.trim();
  if (!title) return;
  todos = [{ id: "t" + nextId++, title }, ...todos];
  draft = "";
  sdk.data({ todos: { items: todos } });
  // 受控输入：先把应用状态同步回引擎，再清空；否则空串 patch 不会刷新 DOM。
  sdk.patch(input.id, { "settings.value": "" });
  updateCount();
}

sdk.onEvent((event) => {
  switch (event.action) {
    case "action.draft":
      draft = event.value ?? "";
      sdk.patch(input.id, { "settings.value": draft });
      break;
    case "action.enter":
      if (event.value === "Enter") addTodo();
      break;
    case "action.add":
      addTodo();
      break;
    case "action.clear":
      if (todos.length === 0) break;
      todos = [];
      sdk.data({ todos: { items: todos } });
      updateCount();
      break;
  }
});
