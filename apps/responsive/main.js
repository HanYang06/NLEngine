import {
  Engine,
  DomHost,
  bindEvents,
  observeResize,
  observeViewport,
} from "../../packages/engine/dist/index.js";
import { basicKinds } from "../../packages/components-basic/dist/index.js";
import { BREAKPOINTS, Sdk, breakpointOf, createUi, layoutPackage } from "../../packages/sdk-ts/dist/index.js";

const host = new DomHost();
const container = document.getElementById("app");
const status = document.getElementById("status");
const engine = new Engine({ host, container, kinds: basicKinds });
const sdk = new Sdk();
sdk.connect((m) => engine.receive(m));
engine.onOutbound((m) => sdk.receive(m));

// 高层层 dogfood：页面骨架、区块、网格都来自 layoutPackage
const ui = createUi(sdk);
const factories = ui.installPackage(layoutPackage);
const Page = factories["nl/page"];
const Section = factories["nl/section"];
const Grid = factories["nl/grid"];

const page = Page();
page.header.add(ui.text({ text: "NLFramework · 响应式", kind: "title" }));
page.footer.add(ui.text({ text: "布局由浏览器算，引擎只回传视口", kind: "muted", class: "resp-foot" }));

const nav = page.aside;
nav.add(ui.text({ text: "导航", kind: "label" }));
for (const label of ["概览", "盒模型", "容器查询", "断点"]) {
  nav.add(ui.button({ text: label }));
}

// 盒模型：padding / gap / min / max / grow 全部从 slot 来
const boxSection = Section();
boxSection.header.add(ui.text({ text: "盒模型", kind: "title" }));
const boxes = ui.row({ class: "resp-row", slot: { gap: 12, flow: "row-wrap" } });
const boxA = ui.column({
  class: "resp-box",
  slot: { padding: 16, gap: 10, minSize: { height: 72 }, maxSize: { width: 320 }, grow: 1 },
});
boxA.add(ui.text({ text: "padding 16 · gap 10", kind: "muted" }));
boxA.add(ui.text({ text: "min-height 72 · max-width 320 · grow 1", kind: "muted" }));
boxes.add(boxA);
const boxB = ui.column({ class: "resp-box resp-box--plain", slot: { padding: 8, minSize: { height: 72 } } });
boxB.add(ui.text({ text: "padding 8", kind: "muted" }));
boxes.add(boxB);
boxSection.content.add(boxes);
page.main.add(boxSection);

// 容器查询：看自己拿到的宽度，不看视口
const cqSection = Section();
cqSection.header.add(ui.text({ text: "容器查询", kind: "title" }));
const cq = ui.column({ class: "nl-cq resp-cq", slot: { padding: 12, gap: 6 } });
cq.add(ui.text({ text: "这块宽度小于 480px 时变红：它只看自己拿到的宽度。", class: "resp-probe" }));
cqSection.content.add(cq);
page.main.add(cqSection);

// 自适应网格：auto-fill 自己决定列数
const gridSection = Section();
gridSection.header.add(ui.text({ text: "自适应网格", kind: "title" }));
const grid = Grid();
grid.set({ class: "resp-grid" });
for (let i = 1; i <= 6; i++) {
  const card = ui.column({ class: "resp-card", slot: { padding: 12, gap: 4 } });
  card.add(ui.text({ text: "卡片 " + i, kind: "title" }));
  card.add(ui.text({ text: "auto-fill / minmax(200px, 1fr)", kind: "muted" }));
  grid.add(card);
}
gridSection.content.add(grid);
page.main.add(gridSection);

// 书写方向：dir 落在行根上并继承到内容；RTL 下首个 flex 项从右侧开始。
const rtlSection = Section();
rtlSection.header.add(ui.text({ text: "RTL 书写方向", kind: "title" }));
const rtlRow = ui.row({ class: "resp-rtl", dir: "rtl", slot: { flow: "row", gap: 8 } });
const rtlFirst = ui.column({ class: "resp-rtl-box", slot: { padding: 8 } });
rtlFirst.add(ui.text({ text: "الأول", kind: "muted" }));
const rtlSecond = ui.column({ class: "resp-rtl-box", slot: { padding: 8 } });
rtlSecond.add(ui.text({ text: "الثاني", kind: "muted" }));
rtlRow.add(rtlFirst);
rtlRow.add(rtlSecond);
rtlSection.content.add(rtlRow);
page.main.add(rtlSection);

ui.root.add(page);
ui.mount();

bindEvents(container, engine, host);
observeResize(container, engine);

status.textContent = "等待视口…";
sdk.onViewport((v) => {
  const bp = breakpointOf(v.width);
  status.dataset.bp = bp;
  status.textContent =
    "视口 " +
    v.width +
    "×" +
    v.height +
    " · " +
    v.orientation +
    " · " +
    bp +
    "（断点 " +
    BREAKPOINTS.md +
    " / " +
    BREAKPOINTS.lg +
    "）";
});
observeViewport(engine);
