import { describe, expect, it } from "vitest";
import { Engine } from "../../engine/src/index.ts";
import { FakeHost, byId, textContent, type FakeEl } from "../../engine/test/fake-host.ts";
import { Sdk, createUi, defineComponent, type Handle, type Ui, type Up } from "../src/index.ts";

const counter = () => {
  let n = 0;
  return () => (++n).toString(16).padStart(16, "0");
};

function setup() {
  const newId = counter();
  const sdk = new Sdk({ newId });
  const ui = createUi(sdk);
  return { sdk, ui, newId };
}

interface InstallDoc {
  root: { kind: string; layout?: Array<{ id: string }> };
  pages: Array<{ id: string; title: string; route: string }>;
  active: string;
}

describe("Handle", () => {
  it("从 root 创建、持有、添加，并导出纯 Node", () => {
    const { ui } = setup();
    const page = ui.page({ title: "首页", route: "/" });
    ui.root.add(page);
    const title = ui.text({ text: "你好" });
    page.add(title);

    expect(ui.root.children).toEqual([page]);
    expect(page.children).toEqual([title]);
    expect(title.parent).toBe(page);
    expect(page.root).toBe(ui.root);
    expect(page.toNode().layout).toHaveLength(1);
    expect(title.toNode().settings).toEqual({ text: "你好" });
    expect(page.path()).toContain("首页");
  });

  it("mount 生成 install 文档，pages / active 正确", () => {
    const { sdk, ui } = setup();
    const page = ui.page({ title: "首页", route: "/" });
    ui.root.add(page);
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m));
    ui.mount();

    const first = sent[0];
    expect(first?.t).toBe("install");
    if (!first || first.t !== "install") throw new Error("expected install");
    const doc = first.doc as InstallDoc;
    expect(doc.root.kind).toBe("app");
    expect(doc.pages).toEqual([{ id: page.id, title: "首页", route: "/" }]);
    expect(doc.active).toBe(page.id);
  });

  it("同一个实例不能挂两次；moveTo 显式移动", () => {
    const { ui } = setup();
    const left = ui.column();
    const right = ui.column();
    const text = ui.text({ text: "x" });
    left.add(text);
    expect(() => right.add(text)).toThrow(/已经挂载/);
    text.moveTo(right);
    expect(left.children).toHaveLength(0);
    expect(right.children).toEqual([text]);
    expect(right.toNode().layout?.[0]?.id).toBe(text.id);
  });

  it("set / on / insertBefore 维护 order", () => {
    const { ui } = setup();
    const page = ui.page({ title: "首页", route: "/" });
    const a = ui.text({ text: "a" });
    const b = ui.text({ text: "b" });
    page.add(a, b);
    const c = ui.text({ text: "c" });
    page.insertBefore(b, c);
    expect(page.children.map((h) => h.id)).toEqual([a.id, c.id, b.id]);
    expect(page.children.map((h) => h.toNode().order)).toEqual([10, 20, 30]);

    a.set({ settings: { text: "A" } });
    expect(a.toNode().settings).toEqual({ text: "A" });
    a.on("click", "action.a");
    expect(a.toNode().on).toEqual({ click: "action.a" });
  });

  it("同一个子节点不能在一次 add 里重复出现", () => {
    const { ui } = setup();
    const page = ui.column();
    const text = ui.text({ text: "x" });
    expect(() => page.add(text, text)).toThrow(/重复/);
  });

  it("remove / clone / find", () => {
    const { ui } = setup();
    const page = ui.page({ title: "首页", route: "/" });
    ui.root.add(page);
    const text = ui.text({ text: "x" });
    page.add(text);
    const copy = text.clone();
    expect(copy.id).not.toBe(text.id);
    expect(copy.toNode().settings).toEqual({ text: "x" });
    text.remove();
    expect(page.children).toHaveLength(0);
    expect(ui.root.findByName("首页")).toBe(page);
    expect(ui.root.find((h) => h.id === page.id)).toBe(page);
  });

  it("toNode 生成的文档能被引擎安装", () => {
    const { ui } = setup();
    const page = ui.page({ title: "首页", route: "/" });
    ui.root.add(page);
    const title = ui.text({ text: "你好" });
    page.add(title);

    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container });
    const doc = {
      schema: "nlframework.tree/1",
      version: 1,
      root: ui.root.toNode(),
      pages: [{ id: page.id, title: "首页", route: "/" }],
      active: page.id,
      data: {},
    };
    engine.install(doc as never);

    expect(engine.node(page.id)?.title).toBe("首页");
    expect(textContent(byId(container, title.id)!)).toBe("你好");
  });

  it("挂载后 add / set 能实时同步到引擎", () => {
    const { sdk, ui } = setup();
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container });
    sdk.connect((m) => engine.receive(m as never));
    engine.onOutbound((m) => sdk.receive(m as never));

    const page = ui.page({ title: "首页", route: "/" });
    ui.root.add(page);
    ui.mount();

    const late = ui.text({ text: "late" });
    page.add(late);
    expect(engine.node(late.id)).toBeDefined();
    expect(textContent(byId(container, late.id)!)).toBe("late");

    late.set({ settings: { text: "changed" } });
    expect(textContent(byId(container, late.id)!)).toBe("changed");
  });

  it("set 展开成点号 patch：本地与引擎一致，兄弟字段不丢", () => {
    const { sdk, ui } = setup();
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container });
    const sent: Up[] = [];
    sdk.connect((m) => {
      sent.push(m);
      engine.receive(m as never);
    });
    engine.onOutbound((m) => sdk.receive(m as never));

    const page = ui.page({ title: "首页", route: "/" });
    ui.root.add(page);
    const button = ui.button({ text: "A", variant: "primary" });
    page.add(button);
    ui.mount();

    button.set({ settings: { text: "B" } });
    const patch = sent.at(-1);
    expect(patch?.t).toBe("patch");
    if (!patch || patch.t !== "patch") throw new Error("expected patch");
    expect(patch.set).toEqual({ "settings.text": "B" });

    // 引擎侧与本地都保留 variant，不再一边合并一边整块替换
    expect(engine.node(button.id)?.settings).toEqual({ text: "B", variant: "primary" });
    expect(button.toNode().settings).toEqual({ text: "B", variant: "primary" });
    expect(textContent(byId(container, button.id)!)).toBe("B");
  });

  it("set 的非法 settings 字段由引擎报 fault", () => {
    const { sdk, ui } = setup();
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const faults: string[] = [];
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.message) });
    sdk.connect((m) => engine.receive(m as never));
    engine.onOutbound((m) => sdk.receive(m as never));

    const page = ui.page({ title: "首页", route: "/" });
    ui.root.add(page);
    const button = ui.button({ text: "A" });
    page.add(button);
    ui.mount();

    button.set({ settings: { nope: 1 } });
    expect(faults.join("|")).toContain("不在契约里");
  });

  it("点号路径不再在本地节点上留字面量键", () => {
    const { ui } = setup();
    const text = ui.text({ text: "a" });
    text.set({ "settings.text": "b" });
    expect(Object.keys(text.node)).not.toContain("settings.text");
    expect(text.toNode().settings).toEqual({ text: "b" });
  });

  it("dispose 之后不再响应 resync，也不能继续操作", () => {
    const { sdk, ui } = setup();
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m));
    const page = ui.page({ title: "首页", route: "/" });
    ui.root.add(page);
    ui.mount();

    const installs = () => sent.filter((m) => m.t === "install").length;
    expect(installs()).toBe(1);

    sdk.receive({ t: "resync", expect: 1 });
    expect(installs()).toBe(2); // 没 dispose 时会自动重装

    ui.dispose();
    expect(ui.disposed).toBe(true);
    sdk.receive({ t: "resync", expect: 1 });
    expect(installs()).toBe(2); // 已 dispose：不再重装
    expect(() => ui.activate(page)).toThrow(/dispose/);
  });

  it("同一个 Sdk 上换 Ui：dispose 旧的，新的 resync 照常重装", () => {
    const sdk = new Sdk({ newId: counter() });
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m));

    const oldUi = createUi(sdk);
    const oldPage = oldUi.page({ title: "旧", route: "/old" });
    oldUi.root.add(oldPage);
    oldUi.mount();
    oldUi.dispose();

    const ui = createUi(sdk);
    const page = ui.page({ title: "新", route: "/new" });
    ui.root.add(page);
    ui.mount();

    const installs = () => sent.filter((m) => m.t === "install").length;
    const before = installs();
    sdk.receive({ t: "resync", expect: 1 });
    expect(installs()).toBe(before + 1); // 只有新 Ui 重装
    expect(ui.mounted).toBe(true);
  });

  it("resync 默认用当前 Handle 树重装", () => {
    const { sdk, ui } = setup();
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container });
    sdk.connect((m) => engine.receive(m as never));
    engine.onOutbound((m) => sdk.receive(m as never));

    const page = ui.page({ title: "首页", route: "/" });
    ui.root.add(page);
    ui.mount();
    engine.receive({ t: "patch", at: page.id, set: { class: "stale" }, base: 99 });

    expect(sdk.version).toBe(1);
    expect(ui.mounted).toBe(true);
    expect(engine.node(page.id)).toBeDefined();
  });

  it("挂载后 add / set / remove 走协议消息；bind 仍抛错", () => {
    const { sdk, ui } = setup();
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m));
    const page = ui.page({ title: "首页", route: "/" });
    ui.root.add(page);
    ui.mount();

    const late = ui.text({ text: "late" });
    page.add(late);
    const insert = sent.at(-1);
    expect(insert?.t).toBe("insert");
    if (!insert || insert.t !== "insert") throw new Error("expected insert");
    expect(insert.parent).toBe(page.id);
    expect(insert.node.id).toBe(late.id);

    late.set({ settings: { text: "changed" } });
    expect(sent.at(-1)?.t).toBe("patch");

    late.remove();
    expect(sent.at(-1)?.t).toBe("remove");
    expect(() => ui.text({ text: "late" }).bind("text", "user.name")).toThrow(/挂载后/);
  });

  it("挂载后新建的组件局部树在接到根之前不发任何消息", () => {
    const { sdk, ui } = setup();
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m));
    const page = ui.page({ title: "首页", route: "/" });
    ui.root.add(page);
    ui.mount();
    const before = sent.length;
    const local = ui.column();
    const child = ui.text({ text: "local" });
    local.add(child);
    local.set({ class: "local" });
    expect(sent.length).toBe(before);
    page.add(local);
    expect(sent.length).toBe(before + 1);
    expect(sent.at(-1)?.t).toBe("insert");
  });
});

describe("组件工厂", () => {
  type CardHandle = Handle & { header: Handle; body: Handle; actions: Handle };

  const CardDef = defineComponent<unknown, CardHandle>({
    name: "acme/card",
    create(ui: Ui) {
      const root = ui.column({ class: "acme-card" });
      const header = ui.column({ class: "acme-card__head" }).addTo(root);
      const body = ui.column({ class: "acme-card__body" }).addTo(root);
      const actions = ui.row({ class: "acme-card__actions" }).addTo(root);
      return Object.assign(root, { header, body, actions });
    },
  });

  it("绑定 Ui 后调用工厂，子句柄就是 slot", () => {
    const { ui } = setup();
    const Card = ui.defineComponent(CardDef);
    const card = Card();
    const text = ui.text({ text: "hello" });
    card.body.add(text);

    expect(Card.name).toBe("acme/card");
    expect(Card.definition).toBe(CardDef);
    expect(card.name).toBe("acme/card");
    expect(card.is(CardDef)).toBe(true);
    expect(card.node.title).toBe("acme/card");
    expect(card.body.node.title).toBe("acme/card.body");
    expect(card.body.children).toEqual([text]);
    expect(card.toNode().layout).toHaveLength(3);
  });

  it("clone 复制子句柄和组件身份", () => {
    const { ui } = setup();
    const Card = ui.defineComponent(CardDef);
    const card = Card();
    card.body.add(ui.text({ text: "hello" }));
    const copy = card.clone();

    expect(copy.id).not.toBe(card.id);
    expect(copy.is(CardDef)).toBe(true);
    expect(copy.body.id).not.toBe(card.body.id);
    expect(copy.body.parent).toBe(copy);
    expect(copy.body.children).toHaveLength(1);
    expect(copy.toNode().layout).toHaveLength(3);
  });

  it("组件 props 能进入 create", () => {
    const { ui } = setup();
    const BadgeDef = defineComponent({
      name: "acme/badge",
      create(ui: Ui, props: { text: string }) {
        return ui.text({ text: props.text });
      },
    });
    const Badge = ui.defineComponent(BadgeDef);
    const badge = Badge({ text: "NEW" });
    expect(badge.toNode().settings).toEqual({ text: "NEW" });
    expect(badge.is(BadgeDef)).toBe(true);
  });

  it("组件名必须带命名空间", () => {
    expect(() => defineComponent({ name: "card", create: () => createUi(new Sdk()).column() })).toThrow(
      /命名空间/,
    );
  });
});
