import { Engine, DomHost, bindEvents } from "../../packages/engine/dist/index.js";
import { Sdk } from "../../packages/sdk-ts/dist/index.js";

const host = new DomHost();
const container = document.getElementById("app");
const engine = new Engine({ host, container });
const sdk = new Sdk();
const events = [];
sdk.connect((m) => engine.receive(m));
engine.onOutbound((m) => sdk.receive(m));

const root = sdk.app({ slot: { size: { height: 420 } } });
const pageA = sdk.column({ title: "A", slot: { grow: 1, padding: 12, gap: 8 } });
const pageB = sdk.column({ title: "B", slot: { grow: 1, padding: 12 } });
pageB.layout = [sdk.text({ text: "第二页" })];

const emailLabel = sdk.text({ text: "邮箱" });
const emailHelp = sdk.text({ text: "用于登录", kind: "muted" });
const email = sdk.input({
  placeholder: "you@example.com",
  a11y: { labelledBy: emailLabel.id, describedBy: emailHelp.id },
  on: {
    input: "ev.input",
    keydown: "ev.key",
    keyup: "ev.key",
    compositionstart: "ev.compose",
    compositionend: "ev.compose",
  },
});
const noteLabel = sdk.text({ text: "备注" });
const note = sdk.textarea({ placeholder: "写点什么", a11y: { labelledBy: noteLabel.id } });
const fruitLabel = sdk.text({ text: "水果" });
const fruit = sdk.select({
  value: "apple",
  options: [
    { value: "apple", label: "苹果" },
    { value: "pear", label: "梨" },
  ],
  a11y: { labelledBy: fruitLabel.id },
  on: { change: "ev.select" },
});
const remember = sdk.checkbox({
  label: "记住我",
  checked: false,
  on: { change: "ev.check", input: "ev.check" },
});
const taste = sdk.radio({
  label: "口味",
  value: "a",
  options: [
    { value: "a", label: "A" },
    { value: "b", label: "B" },
  ],
  on: { change: "radio.pick" },
});
const eventButton = sdk.button({
  text: "事件按钮",
  on: { pointerdown: "ev.pointer", click: "ev.click", keydown: "ev.key", keyup: "ev.key" },
});
const scrollBox = sdk.column({
  slot: { scroll: "y", size: { height: 72 } },
  on: { scroll: "ev.scroll" },
  layout: Array.from({ length: 8 }, (_, i) => sdk.text({ text: "滚动行 " + (i + 1) })),
});

const imageProbe = sdk.image({
  src: "data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27100%27 height=%2750%27/%3E",
  alt: "布局探针",
  slot: { size: { height: 77 }, maxSize: { width: 180 } },
});
const gridFirst = sdk.text({ text: "跨两列", slot: { gridColumn: "1 / span 2" } });
const grid = sdk.grid({
  columns: "repeat(auto-fill, minmax(120px, 1fr))",
  slot: { size: { width: 480 }, gap: 4 },
  layout: [gridFirst, sdk.text({ text: "g2" }), sdk.text({ text: "g3" }), sdk.text({ text: "g4" })],
});
const boxProbe = sdk.column({
  title: "box",
  slot: { size: { width: 200 }, margin: 6, aspectRatio: 2, overflow: "hidden" },
});
const absProbe = sdk.text({ text: "abs", slot: { position: "absolute", top: 0, right: 0, zIndex: 5 } });
const positioned = sdk.column({ slot: { position: "relative", size: { height: 40 } }, layout: [absProbe] });
const hiddenProbe = sdk.text({ text: "隐藏探针", hidden: true });

pageA.layout = [
  sdk.text({ text: "基础验收", kind: "title" }),
  emailLabel,
  emailHelp,
  email,
  noteLabel,
  note,
  fruitLabel,
  fruit,
  remember,
  taste,
  eventButton,
  scrollBox,
  imageProbe,
  grid,
  positioned,
  boxProbe,
  hiddenProbe,
];

const initialModalButton = sdk.button({ text: "初始模态按钮" });
const initialModal = sdk.modal({ open: true, a11y: { label: "初始对话框" }, layout: [initialModalButton] });
const outerButton = sdk.button({ text: "外层焦点按钮" });
const outerModal = sdk.modal({
  a11y: { label: "外层对话框" },
  layout: [outerButton, sdk.button({ text: "外层第二个按钮" })],
});
const innerButton = sdk.button({ text: "内层焦点按钮" });
const innerModal = sdk.modal({
  a11y: { label: "内层对话框" },
  layout: [innerButton, sdk.button({ text: "内层第二个按钮" })],
});

root.layout = [pageA, pageB, initialModal, outerModal, innerModal];
const doc = sdk.document(root, {
  pages: [
    { id: pageA.id, title: "A", route: "/a" },
    { id: pageB.id, title: "B", route: "/b" },
  ],
  active: pageA.id,
  data: {},
});

sdk.onEvent((e) => {
  events.push(e);
  if (e.action === "radio.pick" && e.payload && typeof e.payload.value === "string") {
    sdk.patch(e.nodeId, { "settings.value": e.payload.value });
  }
});
sdk.install(doc);
bindEvents(container, engine, host);

const ids = {
  pageA: pageA.id,
  pageB: pageB.id,
  initialModal: initialModal.id,
  initialModalButton: initialModalButton.id,
  outerModal: outerModal.id,
  outerButton: outerButton.id,
  innerModal: innerModal.id,
  innerButton: innerButton.id,
  email: email.id,
  note: note.id,
  fruit: fruit.id,
  remember: remember.id,
  taste: taste.id,
  eventButton: eventButton.id,
  scrollBox: scrollBox.id,
  imageProbe: imageProbe.id,
  grid: grid.id,
  gridFirst: gridFirst.id,
  positioned: positioned.id,
  absProbe: absProbe.id,
  boxProbe: boxProbe.id,
  hiddenProbe: hiddenProbe.id,
  root: root.id,
};
window.__foundation = { engine, sdk, host, events, ids, doc };
