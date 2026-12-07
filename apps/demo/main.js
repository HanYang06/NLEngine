import { Engine, DomHost, bindEvents } from "../../packages/engine/dist/index.js";
import { makeDoc, N } from "./doc.js";

const host = new DomHost();
const container = document.getElementById("app");
const status = document.getElementById("status");

let feed = [
  { id: "a", title: "把树编译成一个具体的东西", meta: "08:12" },
  { id: "b", title: "列表不该进结构，该进数据", meta: "08:20" },
  { id: "c", title: "换页不重建", meta: "08:31" },
];

let seq = 0;
const nextItem = () => ({
  id: "n" + ++seq,
  title: "新的一条 #" + seq,
  meta: "刚刚",
});

const engine = new Engine({
  host,
  container,
  onEvent(e) {
    switch (e.action) {
      case "action.home":
        engine.activate(N.pageHome);
        mark(N.btnHome);
        mark(N.btnNotes, false);
        break;
      case "action.notes":
        engine.activate(N.pageNotes);
        mark(N.btnNotes);
        mark(N.btnHome, false);
        break;
      case "action.add":
        feed = [nextItem(), ...feed];
        engine.applyData({ ideas: { feed } });
        break;
      case "action.search": {
        const q = (e.value ?? "").trim().toLowerCase();
        const shown = q ? feed.filter((i) => i.title.toLowerCase().includes(q)) : feed;
        engine.applyData({ ideas: { feed: shown } });
        break;
      }
    }
    render();
  },
});

function mark(id, on = true) {
  engine.patch(id, { class: on ? "is-active" : "" });
}

const PAGE_NAME = { [N.pageHome]: "首页", [N.pageNotes]: "笔记" };

function render() {
  status.textContent =
    "当前页 " +
    (PAGE_NAME[engine.currentPage] ?? "-") +
    " · 已创建元素 " +
    host.created +
    " · 树里节点 " +
    engine.store.nodes.size;
}

engine.install(makeDoc(feed));
bindEvents(container, engine);
render();
