import { describe, expect, it } from "vitest";
import { basicKinds } from "../../components-basic/src/index.ts";
import { Engine } from "../src/engine.ts";
import type { Node, TreeDocument } from "../src/types.ts";
import { defineKind, type Kind } from "../src/kinds.ts";
import { FakeHost, byId, count, textContent, texts, type FakeEl } from "./fake-host.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");

function doc(): TreeDocument {
  return {
    schema: "dendro.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "app",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "column",
          order: 10,
          title: "nav",
          layout: [
            { id: id(3), kind: "button", order: 10, settings: { text: "A" }, on: { click: "action.a" } },
            { id: id(4), kind: "button", order: 20, settings: { text: "B" } },
          ],
        },
        {
          id: id(5),
          kind: "column",
          order: 20,
          title: "main",
          layout: [
            { id: id(6), kind: "text", order: 10, settings: { text: "hello" } },
            {
              id: id(7),
              kind: "list",
              order: 20,
              collection: {
                source: "feed",
                key: "id",
                templates: {
                  item: {
                    id: id(8),
                    kind: "text",
                    order: 0,
                    settings: { text: "" },
                    bind: { text: "item.title" },
                  },
                },
              },
            },
          ],
        },
      ],
    },
    data: {
      feed: [
        { id: "a", title: "one" },
        { id: "b", title: "two" },
      ],
    },
  };
}

function setup(d: TreeDocument = doc(), kinds?: Record<string, Kind>) {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  let n = 100;
  const engine = new Engine({
    host,
    container,
    ...(kinds ? { kinds } : {}),
    newId: () => (n++).toString(16).padStart(16, "0"),
  });
  engine.install(d);
  return { host, container, engine };
}

describe("装载", () => {
  it("整棵树挂上来，id 镜像到元素上", () => {
    const { container } = setup();
    expect(container.children.length).toBe(1);
    expect(byId(container, id(1))?.tag).toBe("div");
    expect(byId(container, id(2))?.attrs.get("data-kind")).toBe("column");
    expect(textContent(byId(container, id(3))!)).toBe("A");
  });

  it("按 order 排序，不按数组顺序", () => {
    const d = doc();
    d.root.layout = [d.root.layout![1]!, d.root.layout![0]!];
    const { container } = setup(d);
    const root = container.children[0]!;
    expect(root.children.map((c) => c.attrs.get("data-nl-id"))).toEqual([id(2), id(5)]);
  });
});

it("order 重复不报错，按 layout 位置兜底", () => {
  const d = doc();
  const layout = d.root.layout!;
  layout[0]!.order = 10;
  layout[1]!.order = 10;
  const { container } = setup(d);
  const root = container.children[0]!;
  expect(root.children.map((c) => c.attrs.get("data-nl-id"))).toEqual([id(2), id(5)]);
});

describe("单节点更新", () => {
  it("改文字，不重建元素", () => {
    const { container, engine } = setup();
    const before = byId(container, id(6))!;
    engine.patch(id(6), { "settings.text": "changed" });
    const after = byId(container, id(6))!;
    expect(after).toBe(before);
    expect(textContent(after)).toBe("changed");
  });

  it("连续 patch 十次也只动这一个元素", () => {
    const { container, host, engine } = setup();
    const before = byId(container, id(6))!;
    const created = host.created;
    for (let i = 0; i < 10; i++) engine.patch(id(6), { "settings.text": "v" + i });
    expect(host.created - created).toBe(0);
    expect(byId(container, id(6))).toBe(before);
  });
});

describe("顺序语义（没写 order）", () => {
  // id(9) > id(8)，所以按 id 排会变成 B,A；layout 里是 A,B。
  const unordered = (): TreeDocument => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      layout: [
        { id: id(9), kind: "text", settings: { text: "A" } },
        { id: id(8), kind: "text", settings: { text: "B" } },
      ],
    },
  });

  it("install 按 layout 顺序，replace 之后顺序不变", () => {
    const d = unordered();
    const { container, engine } = setup(d);
    expect(texts(container)).toEqual(["A", "B"]);

    engine.replace(id(1), d.root);
    expect(texts(container)).toEqual(["A", "B"]);
  });

  it("insert 追加到末尾，move 到指定兄弟前面", () => {
    const d = unordered();
    const { container, engine } = setup(d);

    engine.insert(id(1), { id: id(7), kind: "text", settings: { text: "C" } });
    expect(texts(container)).toEqual(["A", "B", "C"]);

    engine.move(id(7), id(1), undefined, id(9));
    expect(texts(container)).toEqual(["C", "A", "B"]);
  });

  it("写出来的 order 仍然优先", () => {
    const d = unordered();
    d.root.layout = [
      { id: id(9), kind: "text", order: 20, settings: { text: "A" } },
      { id: id(8), kind: "text", order: 10, settings: { text: "B" } },
    ];
    const { container } = setup(d);
    expect(texts(container)).toEqual(["B", "A"]);
  });
});

describe("局部树更新", () => {
  it("replace 保留被寻址节点自己的元素，未变的孩子也复用", () => {
    const { container, host, engine } = setup();
    const nav = byId(container, id(2))!;
    const btnA = byId(container, id(3))!;
    const created = host.created;

    engine.replace(id(2), {
      id: id(2),
      kind: "column",
      order: 10,
      settings: {},
      layout: [
        { id: id(3), kind: "button", order: 10, settings: { text: "A2" } },
        { id: id(4), kind: "button", order: 20, settings: { text: "B" } },
      ],
    });

    expect(byId(container, id(2))).toBe(nav);
    expect(byId(container, id(3))).toBe(btnA);
    expect(textContent(byId(container, id(3))!)).toBe("A2");
    expect(host.created - created).toBe(0);
  });

  it("replace 时多出来的孩子被删掉", () => {
    const { container, engine } = setup();
    engine.replace(id(2), {
      id: id(2),
      kind: "column",
      order: 10,
      layout: [{ id: id(3), kind: "button", order: 10, settings: { text: "A" } }],
    });
    expect(byId(container, id(3))).toBeTruthy();
    expect(byId(container, id(4))).toBeUndefined();
  });
});

describe("数据更新", () => {
  it("装载时就按数据展开集合", () => {
    const { container } = setup();
    expect(texts(container)).toContain("one");
    expect(texts(container)).toContain("two");
  });

  it("数据里多一条，只新增一个节点，已有的不重建", () => {
    const { container, host, engine } = setup();
    const list = byId(container, id(7))!;
    const first = list.children[0]!;
    const created = host.created;

    engine.applyData({
      feed: [
        { id: "a", title: "one" },
        { id: "b", title: "two" },
        { id: "c", title: "three" },
      ],
    });

    expect(byId(container, id(7))!.children.length).toBe(3);
    expect(byId(container, id(7))!.children[0]).toBe(first);
    expect(host.created - created).toBe(2); // text 模板：每个条目一个节点（根 span + 内部文字 span）
    expect(texts(container)).toContain("three");
  });

  it("改一条数据的值，元素复用、只改文字", () => {
    const { container, engine } = setup();
    const card = byId(container, id(7))!.children[0]!;
    engine.applyData({
      feed: [
        { id: "a", title: "ONE" },
        { id: "b", title: "two" },
      ],
    });
    const card2 = byId(container, id(7))!.children[0]!;
    expect(card2).toBe(card);
    expect(texts(container)).toContain("ONE");
  });

  it("数据里少一条，节点消失", () => {
    const { container, engine } = setup();
    engine.applyData({ feed: [{ id: "a", title: "one" }] });
    expect(byId(container, id(7))!.children.length).toBe(1);
    expect(texts(container)).not.toContain("two");
  });
});

describe("路由", () => {
  it("没激活的页面不挂；切过去挂上；切回来复用元素", () => {
    const d = doc();
    d.pages = [
      { id: id(5), title: "main", route: "/a" },
      { id: id(9), title: "other", route: "/b" },
    ];
    d.active = id(5);
    d.root.layout!.push({
      id: id(9),
      kind: "column",
      order: 30,
      layout: [{ id: id(10), kind: "text", order: 10, settings: { text: "page-b" } }],
    });

    const { container, engine } = setup(d);
    const slot = container.children[0]!;
    expect(byId(container, id(9))).toBeUndefined();
    expect(count(slot)).toBeGreaterThan(0);

    engine.activate(id(9));
    expect(byId(container, id(9))).toBeTruthy();
    expect(texts(container)).toContain("page-b");

    const pageB = byId(container, id(9))!;
    engine.activate(id(5));
    expect(byId(container, id(9))).toBeUndefined();
    engine.activate(id(9));
    // 切回来必须是同一个元素，不是新建的
    expect(byId(container, id(9))).toBe(pageB);
  });
});

describe("事件", () => {
  it("点节点时把动作交回去", () => {
    const seen: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, onEvent: (e) => seen.push(e.action) });
    engine.install(doc());
    engine.dispatch(id(3), "click");
    expect(seen).toEqual(["action.a"]);
  });
});

describe("组件契约", () => {
  it("注册表与 kinds.json 一一对应", async () => {
    const { defaultKinds } = await import("../src/kinds.ts");
    const { KIND_NAMES } = await import("../src/generated/kinds.ts");
    expect(Object.keys(defaultKinds).sort()).toEqual([...KIND_NAMES].sort());
  });

  it("每个 kind 都能造出元素并更新", async () => {
    const { defaultKinds } = await import("../src/kinds.ts");
    const { FakeHost } = await import("./fake-host.ts");
    const host = new FakeHost();
    for (const [name, kind] of Object.entries(defaultKinds)) {
      const node = { id: "0".repeat(16), kind: name, order: 0, settings: {}, layout: [] };
      const h = kind.create({ host, node });
      kind.update({ host, node }, h);
      expect(h.el, name).toBeTruthy();
    }
  });

  it("基础组件包与 kinds.json 的 basic 段一一对应", async () => {
    const [{ BASIC_KIND_FIELDS, BASIC_KIND_NAMES }, { basicKinds }] = await Promise.all([
      import("../../components-basic/src/generated/kinds.ts"),
      import("../../components-basic/src/index.ts"),
    ]);
    expect(Object.keys(basicKinds).sort()).toEqual([...BASIC_KIND_NAMES].sort());
    for (const [name, kind] of Object.entries(basicKinds)) {
      expect(kind.fields, name).toEqual(BASIC_KIND_FIELDS[name]);
    }
  });

  it("settings 里有契约外的字段就报错", () => {
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.message) });
    const d = doc();
    d.root.layout![0]!.settings = { gap: 8 };
    engine.install(d);
    expect(faults.join("|")).toContain("gap");
  });
});

describe("协议", () => {
  it("装载后是第 1 版，每条消息 +1", () => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container });
    const versions: number[] = [];
    engine.onOutbound((m) => {
      if (m.t === "version") versions.push(m.v);
    });
    engine.receive({ t: "install", doc: doc() });
    engine.receive({ t: "patch", at: id(6), set: { "settings.text": "x" } });
    engine.receive({ t: "data", patch: { feed: [] } });
    expect(versions).toEqual([1, 2, 3]);
  });

  it("版本对不上就要求重发，而且不应用", () => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container });
    const resyncs: number[] = [];
    const codes: string[] = [];
    engine.onOutbound((m) => {
      if (m.t === "resync") resyncs.push(m.expect);
      if (m.t === "fault") codes.push(m.code);
    });
    engine.receive({ t: "install", doc: doc() });
    engine.receive({ t: "patch", at: id(6), set: { "settings.text": "坏消息" }, base: 99 });
    expect(resyncs).toEqual([1]);
    expect(engine.version).toBe(1);
    expect(codes).toEqual(["stale"]);
    expect(textContent(byId(container, id(6))!)).toBe("hello");
  });

  it("事件从引擎推回去", () => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container });
    const seen: string[] = [];
    engine.onOutbound((m) => {
      if (m.t === "event") seen.push(m.action);
    });
    engine.receive({ t: "install", doc: doc() });
    engine.dispatch(id(3), "click");
    expect(seen).toEqual(["action.a"]);
  });
});

describe("计数与回退可观测性", () => {
  it("messages / faults / resyncs / byCode 各就各位", () => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const faults: string[] = [];
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name ?? "") });

    engine.receive({ t: "install", doc: doc() });
    expect(engine.counters.messages).toBe(1);
    expect(engine.counters.faults).toBe(0);

    // 版本对不上：记一次 resync + 一个 stale fault，消息本身不应用
    engine.receive({ t: "data", patch: { feed: [] }, base: 99 });
    expect(engine.counters.messages).toBe(2);
    expect(engine.counters.resyncs).toBe(1);
    expect(engine.counters.faults).toBe(1);
    expect(engine.counters.byCode.stale).toBe(1);

    // 契约错误按码计数
    engine.receive({ t: "patch", at: id(6), set: { "settings.nope": 1 } });
    expect(engine.counters.faults).toBe(2);
    expect(engine.counters.byCode.settings).toBe(1);

    // 找不到节点是 tree
    engine.receive({ t: "patch", at: "?".repeat(0) || "f".repeat(16), set: { class: "x" } });
    expect(engine.counters.byCode.tree).toBeGreaterThanOrEqual(1);
    expect(faults.length).toBeGreaterThanOrEqual(3);
  });

  it("kind 命名不合法时 fault 给出命名规则", () => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const faults: string[] = [];
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.message) });
    engine.install({
      schema: "nlframework.tree/1",
      version: 1,
      root: { id: id(1), kind: "badKind", order: 0 },
    });
    expect(faults.join("|")).toContain("节点 kind 不合法");
    expect(faults.join("|")).toContain("^[a-z][a-z0-9_]*$");
  });
});

describe("静态 bind", () => {
  it("装载时就按数据填好", () => {
    const d = doc();
    d.data = { greeting: "你好" };
    d.root.layout!.push({
      id: id(20),
      kind: "text",
      order: 30,
      bind: { text: "greeting" },
    } as never);
    const { container } = setup(d);
    expect(textContent(byId(container, id(20))!)).toBe("你好");
  });

  it("数据一变就跟着变，元素不重建", () => {
    const d = doc();
    d.data = { greeting: "你好" };
    d.root.layout!.push({ id: id(20), kind: "text", order: 30, bind: { text: "greeting" } } as never);
    const { container, engine } = setup(d);
    const before = byId(container, id(20))!;
    engine.applyData({ greeting: "再见" });
    expect(byId(container, id(20))).toBe(before);
    expect(textContent(before)).toBe("再见");
  });
});

describe("移动节点", () => {
  it("挪到另一个父亲下面，元素复用", () => {
    const { container, engine } = setup();
    const btn = byId(container, id(3))!;
    engine.move(id(3), id(5));
    expect(byId(container, id(3))).toBe(btn);
    const main = byId(container, id(5))!;
    expect(main.children.some((c) => c.attrs.get("data-nl-id") === id(3))).toBe(true);
    const nav = byId(container, id(2))!;
    expect(nav.children.some((c) => c.attrs.get("data-nl-id") === id(3))).toBe(false);
  });

  it("不能挪进自己的子树", () => {
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.message) });
    engine.install(doc());
    engine.move(id(2), id(3));
    expect(faults.join("|")).toContain("自己的子树");
  });
});

describe("统计", () => {
  it("改一个节点只算一次（统计按消息重置）", () => {
    const { engine } = setup();
    engine.receive({ t: "patch", at: id(6), set: { "settings.text": "x" } });
    expect(engine.stats.patched).toBe(1);
    expect(engine.stats.created).toBe(0);
    expect(engine.stats.removed).toBe(0);
  });

  it("数据加一条只新建一个节点（元素是 kind 内部的事，不算节点）", () => {
    const { engine } = setup();
    engine.receive({
      t: "data",
      patch: {
        feed: [
          { id: "a", title: "one" },
          { id: "b", title: "two" },
          { id: "c", title: "three" },
        ],
      },
    });
    expect(engine.stats.created).toBe(1);
    expect(engine.stats.patched).toBe(0);
    expect(engine.stats.removed).toBe(0);
  });
});

describe("换页保住状态", () => {
  function routeDoc() {
    const d = doc();
    d.pages = [
      { id: id(5), title: "a", route: "/a" },
      { id: id(9), title: "b", route: "/b" },
    ];
    d.active = id(5);
    d.root.layout!.push({
      id: id(9),
      kind: "column",
      order: 30,
      layout: [{ id: id(10), kind: "text", order: 10, settings: { text: "page-b" } }],
    } as never);
    // 页面里放一个可滚动的容器
    (d.root.layout![1]!.layout as unknown[]).push({
      id: id(11),
      kind: "column",
      order: 30,
      slot: { scroll: "y" },
      layout: [{ id: id(12), kind: "text", order: 10, settings: { text: "scroll-me" } }],
    });
    return d;
  }

  it("切走再切回，焦点回到原来的节点", () => {
    const { container, host, engine } = setup(routeDoc());
    const target = byId(container, id(6))!;
    host.focus(target);
    engine.activate(id(9));
    engine.activate(id(5));
    expect(host.focused).toBe(byId(container, id(6)));
  });

  it("切走再切回，滚动位置还在", () => {
    const { container, host, engine } = setup(routeDoc());
    const scroller = byId(container, id(11))!;
    host.setScroll(scroller, 0, 240);
    engine.activate(id(9));
    engine.activate(id(5));
    expect(host.scrollOf(scroller).y).toBe(240);
  });
});

describe("重排只搬该搬的", () => {
  it("两个兄弟对调，只移动一个", () => {
    const { container, host, engine } = setup();
    const before = host.inserts;
    engine.replace(id(2), {
      id: id(2),
      kind: "column",
      order: 10,
      layout: [
        { id: id(4), kind: "button", order: 10, settings: { text: "B" } },
        { id: id(3), kind: "button", order: 20, settings: { text: "A" } },
      ],
    });
    expect(host.inserts - before).toBe(1);
    const nav = byId(container, id(2))!;
    expect(nav.children.map((c) => c.attrs.get("data-nl-id"))).toEqual([id(4), id(3)]);
  });
});

describe("前人踩过的坑", () => {
  it("重复 id 要报错，不能把整张表覆盖掉", () => {
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ":" + e.message) });
    const d = doc();
    (d.root.layout![0]!.layout as unknown[]).push({
      id: id(3),
      kind: "button",
      order: 30,
      settings: { text: "dup" },
    });
    engine.install(d);
    expect(faults.join("|")).toContain("tree");
    expect(faults.join("|")).toContain("重复的节点 id");
  });

  it("pages 指向不存在的节点：fault(page)，且不动旧树", () => {
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    let n = 100;
    const engine = new Engine({
      host,
      container,
      newId: () => (n++).toString(16).padStart(16, "0"),
      onFault: (e) => faults.push(e.name + ":" + e.message),
    });
    engine.install(doc());
    const before = engine.version;
    const d = doc();
    d.pages = [{ id: id(99), title: "幽灵页", route: "/ghost" }];
    d.active = id(99);
    engine.install(d);
    expect(faults.join("|")).toContain("page");
    expect(faults.join("|")).toContain("页面不在树里");
    expect(engine.version).toBe(before);
    expect(engine.node(id(1))).not.toBeNull();
  });

  it("active 不在 pages 里：fault(page)", () => {
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    let n = 100;
    const engine = new Engine({
      host,
      container,
      newId: () => (n++).toString(16).padStart(16, "0"),
      onFault: (e) => faults.push(e.name + ":" + e.message),
    });
    const d = doc();
    d.pages = [{ id: id(2), title: "导航", route: "/nav" }];
    d.active = id(3);
    engine.install(d);
    expect(faults.join("|")).toContain("page");
    expect(faults.join("|")).toContain("active 不在 pages 里");
  });

  it("重复页面 id：fault(page)", () => {
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    let n = 100;
    const engine = new Engine({
      host,
      container,
      newId: () => (n++).toString(16).padStart(16, "0"),
      onFault: (e) => faults.push(e.name + ":" + e.message),
    });
    const d = doc();
    d.pages = [
      { id: id(2), title: "导航", route: "/nav" },
      { id: id(2), title: "重复", route: "/dup" },
    ];
    d.active = id(2);
    engine.install(d);
    expect(faults.join("|")).toContain("重复的页面 id");
  });

  it("合法 pages / active 正常装载", () => {
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    let n = 100;
    const engine = new Engine({
      host,
      container,
      newId: () => (n++).toString(16).padStart(16, "0"),
      onFault: (e) => faults.push(e.name + ":" + e.message),
    });
    const d = doc();
    d.pages = [{ id: id(2), title: "导航", route: "/nav" }];
    d.active = id(2);
    engine.install(d);
    expect(faults).toEqual([]);
    expect(engine.currentPage).toBe(id(2));
  });

  it("kind 变了必须换元素，不能拿 span 当 button", () => {
    const { container, engine } = setup();
    expect(byId(container, id(6))!.tag).toBe("span");
    engine.replace(id(6), { id: id(6), kind: "button", order: 10, settings: { text: "一按钮" } });
    expect(byId(container, id(6))!.tag).toBe("button");
  });

  it("值没变的 patch 不动 DOM", () => {
    const { engine } = setup();
    engine.receive({ t: "patch", at: id(6), set: { "settings.text": "hello" }, base: 0 });
    expect(engine.stats.patched).toBe(0);
  });

  it("输入框的值走 property，不是 attribute", () => {
    const d = doc();
    (d.root.layout![1]!.layout as unknown[]).push({
      id: id(30),
      kind: "input",
      order: 30,
      settings: { placeholder: "搜", value: "abc" },
    });
    const { container } = setup(d);
    const el = byId(container, id(30))!;
    expect(el.props.get("value")).toBe("abc");
    expect(el.attrs.has("value")).toBe(false);
  });

  it("收起来的页面有上限，超了真销毁", () => {
    const d = doc();
    const pages = [];
    const layout = d.root.layout as unknown[];
    for (let i = 0; i < 6; i++) {
      const pid = id(100 + i);
      pages.push({ id: pid, title: "p" + i, route: "/p" + i });
      layout.push({
        id: pid,
        kind: "column",
        order: 100 + i,
        layout: [{ id: id(200 + i), kind: "text", order: 10, settings: { text: "p" + i } }],
      });
    }
    d.pages = pages;
    d.active = pages[0]!.id;

    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, maxParked: 2 });
    engine.install(d);

    for (const p of pages) engine.activate(p.id);
    // 全都切一遍之后，只留了 2 张
    expect((engine as unknown as { pageStates: Map<string, unknown> }).pageStates.size).toBe(2);
  });
});

describe("输入法", () => {
  it("合成期间不写 value，合成结束才写", () => {
    const d = doc();
    (d.root.layout![1]!.layout as unknown[]).push({
      id: id(40),
      kind: "input",
      order: 40,
      settings: { value: "a" },
    });
    const { container, host, engine } = setup(d);
    const el = byId(container, id(40))!;

    host.compose(el, true);
    engine.patch(id(40), { "settings.value": "abc" });
    expect(el.props.get("value")).toBe("a"); // 合成期间不打断

    host.compose(el, false);
    engine.patch(id(40), { "settings.value": "abcdef" });
    expect(el.props.get("value")).toBe("abcdef");
  });
});

describe("几何回流", () => {
  it("把滚动位置和尺寸报出去", () => {
    const { container, engine } = setup();
    const el = byId(container, id(6))!;
    el.scroll = { x: 3, y: 40 };
    el.size = { w: 100, h: 200 };

    const seen: Array<Record<string, unknown>> = [];
    engine.onOutbound((m) => {
      if (m.t === "geometry") seen.push(m as unknown as Record<string, unknown>);
    });
    engine.reportGeometry(id(6));
    expect(seen[0]).toMatchObject({ nodeId: id(6), x: 3, y: 40, width: 100, height: 200 });
  });
});

describe("窗口化", () => {
  function windowDoc() {
    const d = doc();
    const list = d.root.layout![1]!.layout![1] as unknown as { collection: Record<string, unknown> };
    list.collection.window = { itemHeight: 20 };
    d.data = { feed: { total: 1000, offset: 100, items: [{ id: "a" }, { id: "b" }, { id: "c" }] } };
    return d;
  }

  it("只展开看得见的那一段，上下留白撑出总高度", () => {
    const { container } = setup(windowDoc());
    const list = byId(container, id(7))!;
    expect(list.children.length).toBe(3);
    expect(list.vars.get("--nl-pad-top")).toBe("2000px"); // 100 * 20
    expect(list.vars.get("--nl-pad-bottom")).toBe("17940px"); // (1000-100-3) * 20
  });

  it("换一段就只换那一段，节点数不变", () => {
    const { container, engine } = setup(windowDoc());
    engine.applyData({ feed: { total: 1000, offset: 200, items: [{ id: "x" }, { id: "y" }] } });
    const list = byId(container, id(7))!;
    expect(list.children.length).toBe(2);
    expect(list.vars.get("--nl-pad-top")).toBe("4000px");
    expect(engine.store.nodes.size).toBeLessThan(40);
  });

  it("source 给数组会当场报 fault，而不是静默空白", () => {
    const faults: string[] = [];
    const d = windowDoc();
    d.data = { feed: [{ id: "a", title: "一" }] };
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.message) });
    engine.install(windowDoc());
    const listBefore = byId(container, id(7))!;
    engine.install(d);

    expect(faults.join("|")).toContain("不能是数组");
    expect(byId(container, id(7))).toBe(listBefore);
  });

  it("source 给 map 会当场报 fault（map + window 不支持）", () => {
    const faults: string[] = [];
    const d = windowDoc();
    d.data = { feed: { a: { title: "一" }, b: { title: "二" } } };
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.message) });
    engine.install(windowDoc());
    const listBefore = byId(container, id(7))!;
    engine.install(d);

    expect(faults.join("|")).toContain("不支持 map 形态");
    expect(byId(container, id(7))).toBe(listBefore);
  });

  it("itemHeight 不是正数会报 fault，整条 install 被拒绝并保留旧树", () => {
    const faults: string[] = [];
    const d = windowDoc();
    (d.root.layout![1]!.layout![1] as unknown as { collection: { window: unknown } }).collection.window = {
      itemHeight: 0,
    };
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.message) });
    const good = windowDoc();
    good.data = { feed: { total: 0, offset: 0, items: [] } };
    engine.install(good);
    const listBefore = byId(container, id(7))!;
    engine.install(d);

    expect(faults.join("|")).toContain("itemHeight 必须是正数");
    expect(byId(container, id(7))).toBe(listBefore);
    expect(listBefore.vars.get("--nl-pad-top")).toBe("0px");
  });

  it("total / offset 是坏数字时夹到合法区间", () => {
    const d = windowDoc();
    d.data = { feed: { total: -5, offset: Number.NaN, items: [{ id: "a" }] } };
    const { container } = setup(d);
    const list = byId(container, id(7))!;
    expect(list.vars.get("--nl-pad-top")).toBe("0px");
    expect(list.vars.get("--nl-pad-bottom")).toBe("0px");
    expect(list.children.length).toBe(1);
  });
});

describe("深树", () => {
  it("超过深度上限就报错，而不是递归爆栈", () => {
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, maxDepth: 5, onFault: (e) => faults.push(e.message) });

    let leaf: Record<string, unknown> = { id: id(900), kind: "text", order: 10, settings: { text: "底" } };
    for (let depth = 0; depth < 20; depth++) {
      leaf = { id: id(800 + depth), kind: "column", order: 10, layout: [leaf] };
    }
    engine.install({
      schema: "nlframework.tree/1",
      version: 1,
      root: leaf as never,
      pages: [],
      active: "",
      data: {},
    });
    expect(faults.join("|")).toContain("树太深");
  });

  it("2000 层深树走迭代，不爆栈也不截断", () => {
    let leaf: Record<string, unknown> = {
      id: id(9000),
      kind: "text",
      order: 10,
      settings: { text: "底" },
    };
    for (let depth = 0; depth < 2000; depth++) {
      leaf = { id: id(10000 + depth), kind: "column", order: 10, layout: [leaf] };
    }
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.message) });
    engine.install({ schema: "nlframework.tree/1", version: 1, root: leaf as never });

    expect(faults).toEqual([]);
    expect(engine.store.nodes.size).toBe(2001);
    expect(textContent(byId(container, id(9000))!)).toBe("底");

    // 卸载同样走迭代：整棵删掉不留残余
    engine.remove((leaf as { id: string }).id);
    expect(engine.store.nodes.size).toBe(0);
  });
});

describe("map 形态的集合（以 id 为键的对象）", () => {
  function mapDoc() {
    const d = doc();
    d.data = { feed: { a: { title: "one" }, b: { title: "two" } } };
    return d;
  }

  it("按键展开，顺序跟对象一致", () => {
    const { container } = setup(mapDoc());
    expect(byId(container, id(7))!.children.length).toBe(2);
    expect(texts(container)).toContain("one");
    expect(texts(container)).toContain("two");
  });

  it("改一条只动那一个节点", () => {
    const { container, engine } = setup(mapDoc());
    engine.receive({ t: "data", patch: { feed: { b: { title: "TWO" } } } });
    expect(engine.stats.patched).toBe(1);
    expect(texts(container)).toContain("TWO");
    expect(texts(container)).toContain("one");
  });

  it("删一条只删那一个", () => {
    const { container, engine } = setup(mapDoc());
    engine.receive({ t: "data", patch: { feed: { a: null } } });
    expect(byId(container, id(7))!.children.length).toBe(1);
    expect(texts(container)).not.toContain("one");
  });

  it("新增一条会走全量展开，顺序正确", () => {
    const { container, engine } = setup(mapDoc());
    engine.receive({ t: "data", patch: { feed: { c: { title: "three" } } } });
    expect(byId(container, id(7))!.children.length).toBe(3);
    expect(texts(container)).toContain("three");
  });
});

describe("select：一条数据挑一个模板", () => {
  it("按 select 字段挑模板，类型不同的条目各用各的", () => {
    const d = doc();
    const list = d.root.layout![1]!.layout![1] as unknown as { collection: Record<string, unknown> };
    list.collection = {
      source: "feed",
      key: "id",
      select: "type",
      templates: {
        card: { id: id(50), kind: "card", order: 0, settings: { title: "" }, bind: { title: "item.title" } },
        row: { id: id(51), kind: "item", order: 0, settings: { title: "" }, bind: { title: "item.title" } },
      },
    };
    d.data = {
      feed: [
        { id: "a", type: "card", title: "我是卡" },
        { id: "b", type: "row", title: "我是条目" },
      ],
    };
    const { container } = setup(d, basicKinds);
    const kids = byId(container, id(7))!.children;
    expect(kids.length).toBe(2);
    expect(kids[0]!.className).toBe("nl-card");
    expect(kids[1]!.className).toBe("nl-item");
  });
});

describe("嵌套集合", () => {
  it("模板里再放一个集合，也要展开", () => {
    const d = doc();
    const list = d.root.layout![1]!.layout![1] as unknown as { collection: Record<string, unknown> };
    list.collection = {
      source: "feed",
      key: "id",
      templates: {
        item: {
          id: id(60),
          kind: "column",
          order: 0,
          layout: [
            {
              id: id(61),
              kind: "list",
              order: 0,
              collection: {
                source: "tags",
                key: "id",
                templates: { t: { id: id(62), kind: "text", order: 0, bind: { text: "item.title" } } },
              },
            },
          ],
        },
      },
    };
    d.data = {
      feed: [{ id: "a" }],
      tags: [
        { id: "t1", title: "内部一" },
        { id: "t2", title: "内部二" },
      ],
    };
    const { container } = setup(d);
    const outer = byId(container, id(7))!;
    const item = outer.children[0]!;
    const innerList = item.children[0]!;
    expect(innerList.children.length).toBe(2);
    expect(texts(container)).toContain("内部一");
  });

  it("后来新增的条目，里面的集合也要展开", () => {
    const d = doc();
    const list = d.root.layout![1]!.layout![1] as unknown as { collection: Record<string, unknown> };
    list.collection = {
      source: "feed",
      key: "id",
      templates: {
        item: {
          id: id(70),
          kind: "column",
          order: 0,
          layout: [
            {
              id: id(71),
              kind: "list",
              order: 0,
              collection: {
                source: "tags",
                key: "id",
                templates: { t: { id: id(72), kind: "text", order: 0, bind: { text: "item.title" } } },
              },
            },
          ],
        },
      },
    };
    d.data = { feed: [{ id: "a" }], tags: [{ id: "t1", title: "内部一" }] };
    const { container, engine } = setup(d);

    engine.applyData({ feed: [{ id: "a" }, { id: "b" }] });
    const outer = byId(container, id(7))!;
    expect(outer.children.length).toBe(2);
    const second = outer.children[1]!;
    expect(second.children[0]!.children.length).toBe(1);
  });
});

describe("边角", () => {
  it("激活不存在的页面要报错", () => {
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name) });
    engine.install(doc());
    engine.activate(id(999));
    expect(faults).toContain("page");
  });

  it("删掉正在显示的页面之后，不能在旧状态上继续切", () => {
    const d = doc();
    d.pages = [
      { id: id(5), title: "a", route: "/a" },
      { id: id(9), title: "b", route: "/b" },
    ];
    d.active = id(5);
    d.root.layout!.push({ id: id(9), kind: "column", order: 30, layout: [] } as never);

    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container });
    engine.install(d);
    engine.remove(id(5));
    expect(engine.currentPage).toBe(null);
    engine.activate(id(9));
    expect(engine.currentPage).toBe(id(9));
  });

  it("replace 一个窗口化集合，窗口参数照样生效", () => {
    const d = doc();
    const list = d.root.layout![1]!.layout![1] as unknown as { collection: Record<string, unknown> };
    list.collection.window = { itemHeight: 10 };
    d.data = { feed: { total: 100, offset: 0, items: [{ id: "a" }] } };
    const { container, engine } = setup(d);
    engine.replace(id(7), {
      id: id(7),
      kind: "list",
      order: 20,
      collection: { ...list.collection } as never,
    });
    const el = byId(container, id(7))!;
    expect(el.vars.get("--nl-pad-bottom")).toBe("990px"); // (100 - 0 - 1) * 10
  });
});

describe("跨页移动", () => {
  it("把节点从一页挪到另一页，元素复用", () => {
    const d = doc();
    d.pages = [
      { id: id(5), title: "a", route: "/a" },
      { id: id(9), title: "b", route: "/b" },
    ];
    d.active = id(5);
    d.root.layout!.push({
      id: id(9),
      kind: "column",
      order: 30,
      layout: [{ id: id(10), kind: "text", order: 10, settings: { text: "b 页" } }],
    } as never);

    const { container, engine } = setup(d);
    const btn = byId(container, id(3))!;
    engine.activate(id(9));
    engine.move(id(3), id(9));
    engine.activate(id(5));
    engine.activate(id(9));
    expect(byId(container, id(3))).toBe(btn);
    const pageB = byId(container, id(9))!;
    expect(pageB.children.some((c) => c.attrs.get("data-nl-id") === id(3))).toBe(true);
  });
});

describe("patch 也要守契约", () => {
  it("settings 里写契约外的字段会报错", () => {
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.message) });
    engine.install(doc());
    engine.patch(id(6), { "settings.nope": 1 });
    expect(faults.join("|")).toContain("不在契约里");
  });
});

describe("分块装载", () => {
  const idsInOrder = (el: FakeEl, out: string[] = []): string[] => {
    const id = el.attrs.get("data-nl-id");
    if (id) out.push(id);
    for (const c of el.children) idsInOrder(c, out);
    return out;
  };

  it("结果和一次装载完全一致，而且中途让出过主线程", async () => {
    const hostA = new FakeHost();
    const cA = hostA.create("div") as FakeEl;
    let na = 100;
    const a = new Engine({ host: hostA, container: cA, newId: () => (na++).toString(16).padStart(16, "0") });
    a.install(doc());

    const hostB = new FakeHost();
    const cB = hostB.create("div") as FakeEl;
    let nb = 100;
    const b = new Engine({ host: hostB, container: cB, newId: () => (nb++).toString(16).padStart(16, "0") });
    let yields = 0;
    await b.installChunked(doc(), {
      chunkSize: 3,
      schedule: async () => {
        yields++;
      },
    });

    expect(yields).toBeGreaterThan(0);
    expect(idsInOrder(cB)).toEqual(idsInOrder(cA));
    expect(b.store.nodes.size).toBe(a.store.nodes.size);
  });

  it("分块装载之后照样能更新", async () => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    let n = 100;
    const engine = new Engine({ host, container, newId: () => (n++).toString(16).padStart(16, "0") });
    await engine.installChunked(doc(), { chunkSize: 2, schedule: async () => {} });
    engine.receive({ t: "patch", at: id(6), set: { "settings.text": "改过" } });
    expect(textContent(byId(container, id(6))!)).toBe("改过");
    expect(engine.stats.patched).toBe(1);
  });
});

describe("运行时异常隔离", () => {
  const boom = (phase: "create" | "update" | "destroy"): Kind =>
    defineKind({
      name: "boom",
      create({ host }) {
        if (phase === "create") throw new Error("boom-create");
        const el = host.create("div");
        return { el, container: el, parts: {} };
      },
      update() {
        if (phase === "update") throw new Error("boom-update");
      },
      destroy() {
        if (phase === "destroy") throw new Error("boom-destroy");
      },
    });

  const isolated = (): TreeDocument => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        { id: id(2), kind: "text", order: 10, settings: { text: "good" } },
        { id: id(3), kind: "boom", order: 20 },
      ],
    },
  });

  const setupBoom = (phase: "create" | "update" | "destroy") => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const faults: string[] = [];
    const engine = new Engine({
      host,
      container,
      kinds: { boom: boom(phase) },
      onFault: (e) => faults.push(e.name + "：" + e.message),
    });
    return { host, container, faults, engine };
  };

  it("create 抛错：兜底元素 + fault(runtime)，兄弟节点照常", () => {
    const { container, faults, engine } = setupBoom("create");
    engine.install(isolated());
    expect(texts(container)).toContain("good");
    expect(byId(container, id(3))!.className).toContain("nl-unknown");
    expect(faults.join("|")).toContain("runtime：组件创建失败");
  });

  it("update 抛错：元素还在，消息照常应用、版本照常推进", () => {
    const { container, faults, engine } = setupBoom("update");
    engine.receive({ t: "install", doc: isolated() });
    expect(engine.version).toBe(1);
    const el = byId(container, id(3))!;

    engine.receive({ t: "patch", at: id(3), set: { class: "x" }, base: 1 });
    expect(engine.version).toBe(2);
    expect(byId(container, id(3))).toBe(el);
    expect(faults.join("|")).toContain("runtime：组件更新失败");
  });

  it("destroy 抛错：节点照样删掉，fault 记一笔", () => {
    const { container, faults, engine } = setupBoom("destroy");
    engine.install(isolated());
    engine.remove(id(3));
    expect(byId(container, id(3))).toBeUndefined();
    expect(faults.join("|")).toContain("runtime：组件卸载失败");
  });

  it("destroy 抛错也不挡住重新装载", () => {
    const { container, faults, engine } = setupBoom("destroy");
    engine.install(isolated());
    engine.install(isolated());
    expect(faults.join("|")).toContain("runtime：组件卸载失败");
    expect(byId(container, id(2))).toBeDefined();
    expect(byId(container, id(3))).toBeDefined();
  });

  it("消息级异常：不推进版本，引擎还能继续用", () => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const faults: string[] = [];
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + "：" + e.message) });
    engine.receive({ t: "install", doc: doc() });
    expect(engine.version).toBe(1);

    const original = host.insert.bind(host);
    host.insert = () => {
      throw new Error("dom-boom");
    };
    engine.receive({
      t: "insert",
      parent: id(2),
      node: { id: id(40), kind: "text", settings: { text: "n" } },
      base: 1,
    });
    expect(engine.version).toBe(1);
    expect(faults.join("|")).toContain("runtime：消息 insert 应用失败");

    host.insert = original;
    engine.receive({ t: "patch", at: id(6), set: { "settings.text": "还能用" }, base: 1 });
    expect(engine.version).toBe(2);
    expect(textContent(byId(container, id(6))!)).toBe("还能用");
  });
});

describe("表单 kind", () => {
  const formDoc = (): TreeDocument => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "textarea",
          order: 10,
          settings: { placeholder: "写点什么", value: "hi", rows: 3 },
        },
        { id: id(3), kind: "checkbox", order: 20, settings: { label: "记住我", checked: true } },
        {
          id: id(4),
          kind: "select",
          order: 30,
          settings: {
            value: "b",
            options: [
              { value: "a", label: "A" },
              { value: "b", label: "B" },
            ],
          },
        },
      ],
    },
  });

  it("textarea：多行输入，值与属性都写对", () => {
    const { container } = setup(formDoc());
    const el = byId(container, id(2))!;
    expect(el.tag).toBe("textarea");
    expect(el.attrs.get("placeholder")).toBe("写点什么");
    expect(el.attrs.get("rows")).toBe("3");
    expect(el.props.get("value")).toBe("hi");
  });

  it("checkbox：label 包 input，checked 走 property", () => {
    const { container, engine } = setup(formDoc());
    const el = byId(container, id(3))!;
    expect(el.tag).toBe("label");
    expect(el.className).toContain("nl-checkbox");
    expect(el.attrs.get("data-checked")).toBe("true");
    expect(el.children[1]?.text).toBe("记住我");
    expect(el.children[0]?.props.get("checked")).toBe(true);

    engine.patch(id(3), { "settings.checked": false });
    expect(el.attrs.get("data-checked")).toBeUndefined();
    expect(el.children[0]?.props.get("checked")).toBe(false);
  });

  it("select：选项渲染成 option，按 value 复用，value 变了不动 option", () => {
    const { container, engine } = setup(formDoc());
    const el = byId(container, id(4))!;
    expect(el.tag).toBe("select");
    expect(el.children.map((c) => c.text)).toEqual(["A", "B"]);
    expect(el.children.map((c) => c.attrs.get("value"))).toEqual(["a", "b"]);
    expect(el.props.get("value")).toBe("b");

    // 只改 value 不重建 option
    const before = el.children.slice();
    engine.patch(id(4), { "settings.value": "a" });
    expect(el.children).toEqual(before);

    // 选项列表变化：保留同 value 的 option，只删旧加新并更新 label
    const optA = before[0]!;
    const optB = before[1]!;
    engine.patch(id(4), {
      "settings.options": [
        { value: "b", label: "B2" },
        { value: "c", label: "C" },
      ],
    });
    expect(el.children).toHaveLength(2);
    expect(el.children[0]).toBe(optB);
    expect(el.children[0]!.text).toBe("B2");
    expect(el.children[1]!.text).toBe("C");
    expect(optA.parent).toBeNull();
  });

  it("options 类型不对会报 fault", () => {
    const faults: string[] = [];
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.message) });
    const d = formDoc();
    (d.root.layout![2]!.settings as Record<string, unknown>).options = "nope";
    engine.install(d);
    expect(faults.join("|")).toContain("类型不对");
  });

  const nativeDoc = (): TreeDocument => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "input",
          order: 10,
          settings: {
            name: "email",
            autocomplete: "email",
            required: true,
            readonly: true,
            minlength: 3,
            maxlength: 64,
            pattern: "[^@]+@[^@]+",
          },
        },
        {
          id: id(3),
          kind: "textarea",
          order: 20,
          settings: {
            name: "bio",
            autocomplete: "off",
            required: true,
            readonly: true,
            minlength: 2,
            maxlength: 200,
          },
        },
        {
          id: id(4),
          kind: "select",
          order: 30,
          settings: {
            name: "fruit",
            autocomplete: "off",
            required: true,
            options: [{ value: "a", label: "A" }],
          },
        },
      ],
    },
  });
  function setupWithFaults(d: TreeDocument) {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const faults: string[] = [];
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ": " + e.message) });
    engine.install(d);
    return { host, container, engine, faults };
  }

  it("input：name/autocomplete/required/readonly/minlength/maxlength/pattern 落原生属性，可 patch 清除", () => {
    const { container, engine, faults } = setupWithFaults(nativeDoc());
    expect(faults).toEqual([]);
    const el = byId(container, id(2))!;
    expect(el.tag).toBe("input");
    expect(el.attrs.get("name")).toBe("email");
    expect(el.attrs.get("autocomplete")).toBe("email");
    expect(el.attrs.get("minlength")).toBe("3");
    expect(el.attrs.get("maxlength")).toBe("64");
    expect(el.attrs.get("pattern")).toBe("[^@]+@[^@]+");
    expect(el.props.get("required")).toBe(true);
    expect(el.props.get("readOnly")).toBe(true);

    engine.patch(
      id(2),
      {
        "settings.name": "",
        "settings.autocomplete": "",
        "settings.pattern": "",
        "settings.required": false,
        "settings.readonly": false,
      },
      ["settings.minlength", "settings.maxlength"],
    );
    expect(el.attrs.get("name")).toBeUndefined();
    expect(el.attrs.get("autocomplete")).toBeUndefined();
    expect(el.attrs.get("pattern")).toBeUndefined();
    expect(el.attrs.get("minlength")).toBeUndefined();
    expect(el.attrs.get("maxlength")).toBeUndefined();
    expect(el.props.get("required")).toBe(false);
    expect(el.props.get("readOnly")).toBe(false);

    engine.patch(id(2), { "settings.required": true, "settings.readonly": true });
    expect(el.props.get("required")).toBe(true);
    expect(el.props.get("readOnly")).toBe(true);
  });

  it("textarea：name/autocomplete/required/readonly/minlength/maxlength 落原生属性，可 patch 清除", () => {
    const { container, engine, faults } = setupWithFaults(nativeDoc());
    expect(faults).toEqual([]);
    const el = byId(container, id(3))!;
    expect(el.tag).toBe("textarea");
    expect(el.attrs.get("name")).toBe("bio");
    expect(el.attrs.get("autocomplete")).toBe("off");
    expect(el.attrs.get("minlength")).toBe("2");
    expect(el.attrs.get("maxlength")).toBe("200");
    expect(el.props.get("required")).toBe(true);
    expect(el.props.get("readOnly")).toBe(true);

    engine.patch(
      id(3),
      {
        "settings.name": "",
        "settings.autocomplete": "",
        "settings.required": false,
        "settings.readonly": false,
      },
      ["settings.minlength", "settings.maxlength"],
    );
    expect(el.attrs.get("name")).toBeUndefined();
    expect(el.attrs.get("autocomplete")).toBeUndefined();
    expect(el.attrs.get("minlength")).toBeUndefined();
    expect(el.attrs.get("maxlength")).toBeUndefined();
    expect(el.props.get("required")).toBe(false);
    expect(el.props.get("readOnly")).toBe(false);
  });

  it("select：name/autocomplete/required 落原生属性，可 patch 清除", () => {
    const { container, engine, faults } = setupWithFaults(nativeDoc());
    expect(faults).toEqual([]);
    const el = byId(container, id(4))!;
    expect(el.tag).toBe("select");
    expect(el.attrs.get("name")).toBe("fruit");
    expect(el.attrs.get("autocomplete")).toBe("off");
    expect(el.props.get("required")).toBe(true);

    engine.patch(id(4), {
      "settings.name": "",
      "settings.autocomplete": "",
      "settings.required": false,
    });
    expect(el.attrs.get("name")).toBeUndefined();
    expect(el.attrs.get("autocomplete")).toBeUndefined();
    expect(el.props.get("required")).toBe(false);
  });

  it("P9-06：没有 setProp 的宿主退回布尔 attribute", () => {
    const host = new FakeHost();
    Object.defineProperty(host, "setProp", { value: undefined, configurable: true });
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container });
    engine.install(nativeDoc());
    const el = byId(container, id(2))!;
    expect(el.attrs.get("required")).toBe("true");
    expect(el.attrs.get("readonly")).toBe("true");
    engine.patch(id(2), { "settings.required": false, "settings.readonly": false });
    expect(el.attrs.get("required")).toBeUndefined();
    expect(el.attrs.get("readonly")).toBeUndefined();
  });

  it("P9-06：表单字段类型不对整条 patch 被拒且不改 DOM", () => {
    const { container, engine, faults } = setupWithFaults(nativeDoc());
    const before = faults.length;
    const input = byId(container, id(2))!;
    const textarea = byId(container, id(3))!;
    const select = byId(container, id(4))!;
    engine.patch(id(2), { "settings.required": "yes" });
    engine.patch(id(2), { "settings.minlength": "3" });
    engine.patch(id(2), { "settings.name": 123 });
    engine.patch(id(2), { "settings.pattern": 123 });
    engine.patch(id(3), { "settings.maxlength": 1.5 });
    engine.patch(id(4), { "settings.required": 1 });
    expect(faults.length - before).toBeGreaterThanOrEqual(6);
    expect(faults.filter((f) => f.startsWith("settings:")).length).toBeGreaterThanOrEqual(6);
    expect(input.attrs.get("name")).toBe("email");
    expect(input.attrs.get("minlength")).toBe("3");
    expect(input.attrs.get("pattern")).toBe("[^@]+@[^@]+");
    expect(input.props.get("required")).toBe(true);
    expect(textarea.attrs.get("maxlength")).toBe("200");
    expect(select.props.get("required")).toBe(true);
  });
});

describe("modal", () => {
  const modalDoc = (open: boolean): TreeDocument => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "modal",
          order: 10,
          a11y: { label: "示例对话框" },
          settings: { open },
          layout: [
            { id: id(3), kind: "text", order: 10, settings: { text: "内容" } },
            { id: id(4), kind: "button", order: 20, settings: { text: "关闭" } },
          ],
        },
      ],
    },
  });

  it("关闭时不可见，角色与 aria 已就位", () => {
    const { container, host } = setup(modalDoc(false));
    const el = byId(container, id(2))!;
    expect(el.className).toContain("nl-modal");
    expect(el.attrs.get("role")).toBe("dialog");
    expect(el.attrs.get("aria-modal")).toBe("true");
    expect(el.attrs.get("aria-label")).toBe("示例对话框");
    expect(el.attrs.get("data-open")).toBeUndefined();
    expect(el.attrs.get("tabindex")).toBe("-1");
    expect(host.modalEntered).toEqual([]);
  });

  it("open 由 settings 驱动：开一次进一次，关一次出一次", () => {
    const { container, host, engine } = setup(modalDoc(false));
    const el = byId(container, id(2))!;

    engine.patch(id(2), { "settings.open": true });
    expect(el.attrs.get("data-open")).toBe("true");
    expect(host.modalEntered).toEqual([el]);

    engine.patch(id(2), { "settings.open": true });
    expect(host.modalEntered).toHaveLength(1); // 没真的变，不重复进

    engine.patch(id(2), { "settings.open": false });
    expect(el.attrs.get("data-open")).toBeUndefined();
    expect(host.modalExited).toEqual([el]);
  });

  it("打开状态被移除时把焦点还给宿主", () => {
    const { host, engine } = setup(modalDoc(true));
    engine.remove(id(2));
    expect(host.modalExited).toHaveLength(1);
  });
});

describe("tabs", () => {
  const tabsDoc = (): TreeDocument => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "tabs",
          order: 10,
          layout: [
            {
              id: id(3),
              kind: "tab",
              order: 10,
              settings: { label: "A", selected: true },
              on: { click: "action.a" },
            },
            { id: id(4), kind: "tab", order: 20, settings: { label: "B" }, on: { click: "action.b" } },
            { id: id(5), kind: "tab", order: 30, settings: { label: "C" }, on: { click: "action.c" } },
          ],
        },
      ],
    },
  });

  it("tablist / tab 的角色、选中态与漫游 tabindex", () => {
    const { container } = setup(tabsDoc());
    const list = byId(container, id(2))!;
    expect(list.attrs.get("role")).toBe("tablist");
    const a = byId(container, id(3))!;
    const b = byId(container, id(4))!;
    expect(a.attrs.get("role")).toBe("tab");
    expect(a.attrs.get("aria-selected")).toBe("true");
    expect(a.attrs.get("tabindex")).toBe("0");
    expect(b.attrs.get("aria-selected")).toBe("false");
    expect(b.attrs.get("tabindex")).toBe("-1");
  });

  it("方向键移动焦点并自动激活（触发目标 tab 的 click）", () => {
    const { container, host, engine } = setup(tabsDoc());
    const events: string[] = [];
    engine.onOutbound((m) => {
      if (m.t === "event") events.push(m.action);
    });

    engine.dispatch(id(3), "keydown", "ArrowRight");
    expect(host.focused).toBe(byId(container, id(4)));
    expect(events).toEqual(["action.b"]);

    engine.dispatch(id(4), "keydown", "ArrowLeft");
    expect(host.focused).toBe(byId(container, id(3)));

    // 首尾环绕 + Home / End
    engine.dispatch(id(3), "keydown", "ArrowLeft");
    expect(host.focused).toBe(byId(container, id(5)));
    engine.dispatch(id(5), "keydown", "Home");
    expect(host.focused).toBe(byId(container, id(3)));
    engine.dispatch(id(3), "keydown", "End");
    expect(host.focused).toBe(byId(container, id(5)));
  });

  it("非 tab 上的方向键照常按事件派发", () => {
    const { engine, host } = setup(modalTabsDocWithText());
    const events: string[] = [];
    engine.onOutbound((m) => {
      if (m.t === "event") events.push(m.action);
    });
    engine.dispatch(id(3), "keydown", "ArrowRight");
    expect(host.focused).toBeNull();
    expect(events).toEqual(["action.text"]);
  });

  const modalTabsDocWithText = (): TreeDocument => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        { id: id(3), kind: "text", order: 10, settings: { text: "x" }, on: { keydown: "action.text" } },
      ],
    },
  });
});

describe("事件扩展", () => {
  const richDoc = (): TreeDocument => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "button",
          order: 10,
          settings: { text: "点我" },
          on: { click: { action: "action.block", prevent: true } },
        },
        { id: id(3), kind: "text", order: 20, settings: { text: "普通" }, on: { click: "action.plain" } },
      ],
    },
  });

  it("on 写对象形式：事件带 type / prevent，dispatch 返回 true", () => {
    const { engine } = setup(richDoc());
    const events: Array<{ type: string; action: string; prevent?: boolean }> = [];
    engine.onOutbound((m) => {
      if (m.t === "event")
        events.push({
          type: m.type,
          action: m.action,
          ...(m.prevent !== undefined ? { prevent: m.prevent } : {}),
        });
    });
    expect(engine.dispatch(id(2), "click", "x")).toBe(true);
    expect(events).toEqual([{ type: "click", action: "action.block", prevent: true }]);
  });

  it("字符串形式照旧，dispatch 返回 false", () => {
    const { engine } = setup(richDoc());
    expect(engine.dispatch(id(3), "click")).toBe(false);
  });

  it("冒泡到祖先的 prevent 也生效（pointerdown）", () => {
    const d = richDoc();
    d.root.layout = [
      {
        id: id(2),
        kind: "column",
        order: 10,
        on: { pointerdown: { action: "action.row", prevent: true } },
        layout: [{ id: id(4), kind: "text", order: 10, settings: { text: "child" } }],
      },
    ];
    const { engine } = setup(d);
    expect(engine.dispatch(id(4), "pointerdown")).toBe(true);
  });
});

describe("无障碍属性", () => {
  it("a11y 落到 aria-* 属性，修改与移除都跟得上", () => {
    const d = doc();
    d.root.layout![0]!.a11y = {
      role: "status",
      label: "状态",
      description: "说明",
      labelledBy: id(3),
      describedBy: id(4),
      live: "polite",
    };
    const { container, engine } = setup(d);
    const el = byId(container, id(2))!;
    expect(el.attrs.get("role")).toBe("status");
    expect(el.attrs.get("aria-label")).toBe("状态");
    expect(el.attrs.get("aria-description")).toBe("说明");
    expect(el.attrs.get("aria-labelledby")).toBe(id(3));
    expect(el.attrs.get("aria-describedby")).toBe(id(4));
    expect(el.attrs.get("aria-live")).toBe("polite");

    engine.patch(id(2), { "a11y.live": "assertive" });
    expect(el.attrs.get("aria-live")).toBe("assertive");

    engine.patch(id(2), { "a11y.live": null });
    expect(el.attrs.get("aria-live")).toBeUndefined();
  });
});

describe("slot 盒模型", () => {
  const slotDoc = (): TreeDocument => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "app",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "row",
          order: 10,
          slot: {
            size: { width: 200, height: "10rem" },
            minSize: { height: 40 },
            maxSize: { width: 600 },
            padding: 12,
            gap: 4,
            grow: 2,
            shrink: 0,
            basis: "50%",
            flow: "row-wrap",
            justify: "between",
            items: "baseline",
            align: "center",
            scroll: "y",
          },
          layout: [{ id: id(3), kind: "text", order: 10, settings: { text: "x" } }],
        },
      ],
    },
  });

  it("slot 映射成属性与 CSS 变量", () => {
    const { container } = setup(slotDoc());
    const el = byId(container, id(2))!;
    expect(el.attrs.get("data-flow")).toBe("row-wrap");
    expect(el.attrs.get("data-items")).toBe("baseline");
    expect(el.attrs.get("data-scroll")).toBe("y");
    expect(el.attrs.has("data-span")).toBe(false);
    expect(el.vars.get("--nl-w")).toBe("200px");
    expect(el.vars.get("--nl-h")).toBe("10rem");
    expect(el.vars.get("--nl-min-h")).toBe("40px");
    expect(el.vars.get("--nl-max-w")).toBe("600px");
    expect(el.vars.get("--nl-pad")).toBe("12px");
    expect(el.vars.get("--nl-gap")).toBe("4px");
    expect(el.vars.get("--nl-grow")).toBe("2");
    expect(el.vars.get("--nl-shrink")).toBe("0");
    expect(el.vars.get("--nl-basis")).toBe("50%");
  });

  it("没写的字段不产生变量，改 slot 会同步", () => {
    const d = slotDoc();
    d.root.layout![0]!.slot = { padding: 6 };
    const { container, engine } = setup(d);
    const el = byId(container, id(2))!;
    expect(el.vars.get("--nl-pad")).toBe("6px");
    expect(el.vars.has("--nl-w")).toBe(false);
    engine.patch(id(2), { slot: { gap: 8 } });
    expect(el.vars.get("--nl-gap")).toBe("8px");
    expect(el.vars.has("--nl-pad")).toBe(false);
  });
});
describe("视口回流", () => {
  it("reportViewport 发消息、算朝向、不推进版本", () => {
    const { engine } = setup();
    const seen: unknown[] = [];
    engine.onOutbound((m) => {
      if (m.t === "viewport") seen.push(m);
    });
    const version = engine.version;
    const messages = engine.counters.messages;
    engine.reportViewport({ width: 1024, height: 768, dpr: 2 });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({
      t: "viewport",
      width: 1024,
      height: 768,
      dpr: 2,
      orientation: "landscape",
    });
    expect(engine.version).toBe(version);
    expect(engine.counters.messages).toBe(messages);
  });

  it("非法宽高忽略；dpr 缺失按 1；方形归竖屏", () => {
    const { engine } = setup();
    const seen: unknown[] = [];
    engine.onOutbound((m) => {
      if (m.t === "viewport") seen.push(m);
    });
    engine.reportViewport({ width: 0, height: 800 });
    engine.reportViewport({ width: Number.NaN, height: 800 });
    expect(seen).toHaveLength(0);
    engine.reportViewport({ width: 600, height: 600 });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ dpr: 1, orientation: "portrait" });
  });
});
describe("组件第一批", () => {
  const rootWith = (children: Node[]): TreeDocument => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: { id: id(1), kind: "app", order: 0, layout: children },
  });

  it("image：src / alt / fit 落到属性，空 src 不写", () => {
    const d = rootWith([
      {
        id: id(2),
        kind: "image",
        order: 10,
        settings: { src: "/a.png", alt: "示例", fit: "contain" },
      },
    ]);
    const { container, engine } = setup(d);
    const el = byId(container, id(2))!;
    expect(el.tag).toBe("img");
    expect(el.attrs.get("src")).toBe("/a.png");
    expect(el.attrs.get("alt")).toBe("示例");
    expect(el.attrs.get("data-fit")).toBe("contain");
    expect(el.attrs.get("loading")).toBe("lazy");
    engine.patch(id(2), { "settings.src": "" });
    expect(el.attrs.get("src")).toBeUndefined();
  });

  it("image：默认 loading=lazy / decoding=async；空串与缺省一样回落默认或清除可选属性", () => {
    const d = rootWith([
      { id: id(2), kind: "image", order: 10, settings: { src: "/a.png" } },
      {
        id: id(3),
        kind: "image",
        order: 20,
        settings: {
          src: "/b.png",
          srcset: "",
          sizes: "",
          loading: "",
          decoding: "",
          fetch_priority: "",
        },
      },
    ]);
    const { container } = setup(d);
    for (const n of [2, 3]) {
      const el = byId(container, id(n))!;
      expect(el.attrs.get("loading")).toBe("lazy");
      expect(el.attrs.get("decoding")).toBe("async");
      for (const attr of ["srcset", "sizes", "fetchpriority", "width", "height"]) {
        expect(el.attrs.has(attr), attr).toBe(false);
      }
    }
  });

  it("image：显式 loading/decoding/srcset/sizes/fetch_priority 与数值宽高落到对应属性", () => {
    const d = rootWith([
      {
        id: id(2),
        kind: "image",
        order: 10,
        settings: {
          src: "/hero.png",
          alt: "主视觉",
          srcset: "/hero-1x.png 1x, /hero-2x.png 2x",
          sizes: "(min-width: 800px) 800px, 100vw",
          loading: "eager",
          decoding: "sync",
          fetch_priority: "high",
          width: 1280,
          height: 720,
        },
      },
    ]);
    const { container } = setup(d);
    const el = byId(container, id(2))!;
    expect(el.attrs.get("loading")).toBe("eager");
    expect(el.attrs.get("decoding")).toBe("sync");
    expect(el.attrs.get("fetchpriority")).toBe("high");
    expect(el.attrs.get("srcset")).toBe("/hero-1x.png 1x, /hero-2x.png 2x");
    expect(el.attrs.get("sizes")).toBe("(min-width: 800px) 800px, 100vw");
    expect(el.attrs.get("width")).toBe("1280");
    expect(el.attrs.get("height")).toBe("720");
    expect(el.attrs.get("src")).toBe("/hero.png");
    expect(el.attrs.get("alt")).toBe("主视觉");
  });

  it("image：patch 覆盖并清除加载/响应式字段，loading/decoding 回落默认", () => {
    const d = rootWith([
      {
        id: id(2),
        kind: "image",
        order: 10,
        settings: {
          src: "/hero.png",
          srcset: "/hero-1x.png 1x",
          sizes: "100vw",
          loading: "eager",
          decoding: "sync",
          fetch_priority: "high",
          width: 1280,
          height: 720,
        },
      },
    ]);
    const { container, engine } = setup(d);
    const el = byId(container, id(2))!;
    engine.patch(id(2), {
      "settings.srcset": "/hero-2x.png 2x",
      "settings.sizes": "50vw",
      "settings.loading": "lazy",
      "settings.decoding": "auto",
      "settings.fetch_priority": "low",
      "settings.width": 640,
      "settings.height": 360,
    });
    expect(el.attrs.get("srcset")).toBe("/hero-2x.png 2x");
    expect(el.attrs.get("sizes")).toBe("50vw");
    expect(el.attrs.get("loading")).toBe("lazy");
    expect(el.attrs.get("decoding")).toBe("auto");
    expect(el.attrs.get("fetchpriority")).toBe("low");
    expect(el.attrs.get("width")).toBe("640");
    expect(el.attrs.get("height")).toBe("360");
    expect(byId(container, id(2))).toBe(el);

    engine.patch(
      id(2),
      {
        "settings.srcset": "",
        "settings.sizes": "",
        "settings.loading": "",
        "settings.decoding": "",
        "settings.fetch_priority": "",
      },
      ["settings.width", "settings.height"],
    );
    expect(el.attrs.get("srcset")).toBeUndefined();
    expect(el.attrs.get("sizes")).toBeUndefined();
    expect(el.attrs.get("fetchpriority")).toBeUndefined();
    expect(el.attrs.get("width")).toBeUndefined();
    expect(el.attrs.get("height")).toBeUndefined();
    expect(el.attrs.get("loading")).toBe("lazy");
    expect(el.attrs.get("decoding")).toBe("async");
    expect(el.attrs.get("src")).toBe("/hero.png");
    expect(byId(container, id(2))).toBe(el);

    engine.patch(id(2), { "settings.loading": "eager", "settings.decoding": "sync" });
    engine.patch(id(2), {}, ["settings.loading", "settings.decoding"]);
    expect(el.attrs.get("loading")).toBe("lazy");
    expect(el.attrs.get("decoding")).toBe("async");
  });

  it("image：更新时加载与响应式属性先于 src 写入", () => {
    const d = rootWith([{ id: id(2), kind: "image", order: 10, settings: { src: "/old.png" } }]);
    const { container, engine, host } = setup(d);
    const el = byId(container, id(2))!;
    const original = host.setAttr.bind(host);
    const order: string[] = [];
    host.setAttr = (target, name, value) => {
      if (target === el) order.push(name);
      original(target, name, value);
    };
    engine.patch(id(2), {
      "settings.src": "/new.png",
      "settings.loading": "eager",
      "settings.decoding": "sync",
      "settings.fetch_priority": "high",
      "settings.srcset": "/new-1x.png 1x",
      "settings.sizes": "100vw",
      "settings.width": 320,
      "settings.height": 180,
    });
    const srcAt = order.indexOf("src");
    expect(srcAt).toBeGreaterThan(-1);
    for (const name of ["loading", "decoding", "fetchpriority", "srcset", "sizes", "width", "height"]) {
      expect(order.indexOf(name), name + " 应先于 src 写入").toBeGreaterThan(-1);
      expect(order.indexOf(name), name + " 应先于 src 写入").toBeLessThan(srcAt);
    }
  });

  it("link：external 加 target/rel，危险 scheme 不写 href", () => {
    const d = rootWith([
      {
        id: id(2),
        kind: "link",
        order: 10,
        settings: { text: "官网", href: "https://example.com", external: true },
      },
    ]);
    const { container, engine } = setup(d);
    const el = byId(container, id(2))!;
    expect(el.tag).toBe("a");
    expect(el.attrs.get("href")).toBe("https://example.com");
    expect(el.attrs.get("target")).toBe("_blank");
    expect(el.attrs.get("rel")).toBe("noopener noreferrer");
    engine.patch(id(2), { "settings.href": "javascript:alert(1)" });
    expect(el.attrs.get("href")).toBeUndefined();
    expect(el.attrs.get("data-href-invalid")).toBe("true");
  });

  it("radio：组名用节点 id，value/disabled 更新不重建 option 元素", () => {
    const d = rootWith([
      {
        id: id(2),
        kind: "radio",
        order: 10,
        settings: {
          label: "口味",
          value: "b",
          options: [
            { value: "a", label: "A" },
            { value: "b", label: "B" },
          ],
        },
      },
    ]);
    const { container, engine } = setup(d);
    const el = byId(container, id(2))!;
    expect(el.tag).toBe("fieldset");
    expect(el.children[0]!.text).toBe("口味");
    const options = el.children[1]!;
    expect(options.children).toHaveLength(2);
    const first = options.children[0]!.children[0]!;
    const second = options.children[1]!.children[0]!;
    expect(first.attrs.get("type")).toBe("radio");
    expect(first.attrs.get("name")).toBe(id(2));
    expect(first.props.get("checked")).toBe(false);
    expect(second.props.get("checked")).toBe(true);
    const firstWrap = options.children[0]!;
    const secondWrap = options.children[1]!;
    engine.patch(id(2), { "settings.value": "a", "settings.disabled": true });
    expect(options.children[0]).toBe(firstWrap);
    expect(options.children[1]).toBe(secondWrap);
    expect(options.children[0]!.children[0]).toBe(first);
    expect(options.children[0]!.children[0]!.props.get("checked")).toBe(true);
    expect(options.children[1]!.children[0]!.props.get("checked")).toBe(false);
    expect(options.children[0]!.children[0]!.props.get("disabled")).toBe(true);
    expect(el.attrs.get("data-disabled")).toBe("true");
  });

  it("spinner：默认 role=status / aria-live=polite", () => {
    const d = rootWith([{ id: id(2), kind: "spinner", order: 10, settings: { label: "加载中" } }]);
    const { container } = setup(d);
    const el = byId(container, id(2))!;
    expect(el.attrs.get("role")).toBe("status");
    expect(el.attrs.get("aria-live")).toBe("polite");
    expect(el.children[1]!.text).toBe("加载中");
  });

  it("disabled 与 input.type 能落到真实控件", () => {
    const d = rootWith([
      { id: id(2), kind: "button", order: 10, settings: { text: "保存", disabled: true } },
      {
        id: id(3),
        kind: "input",
        order: 20,
        settings: { placeholder: "密码", value: "", type: "password", disabled: true },
      },
      { id: id(4), kind: "textarea", order: 30, settings: { value: "", disabled: true } },
      { id: id(5), kind: "checkbox", order: 40, settings: { label: "同意", disabled: true } },
      { id: id(6), kind: "select", order: 50, settings: { value: "a", disabled: true } },
    ]);
    const { container } = setup(d);
    expect(byId(container, id(2))!.props.get("disabled")).toBe(true);
    const input = byId(container, id(3))!;
    expect(input.attrs.get("type")).toBe("password");
    expect(input.props.get("disabled")).toBe(true);
    expect(byId(container, id(4))!.props.get("disabled")).toBe(true);
    expect(byId(container, id(5))!.children[0]!.props.get("disabled")).toBe(true);
    expect(byId(container, id(6))!.props.get("disabled")).toBe(true);
  });
});

describe("组件第二批", () => {
  const rootWith = (children: Node[]): TreeDocument => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: { id: id(1), kind: "app", order: 0, layout: children },
  });

  it("table：caption / columns / rows 生成语义表格并原地更新", () => {
    const { container, engine } = setup(
      rootWith([
        {
          id: id(2),
          kind: "table",
          order: 10,
          settings: {
            caption: "成员",
            columns: [
              { value: "name", label: "姓名" },
              { value: "role", label: "角色" },
            ],
            rows: [["Ada", "维护"], ["Lin"]],
          },
        },
      ]),
      basicKinds,
    );
    const table = byId(container, id(2))!;
    expect(table.tag).toBe("table");
    expect(table.children.map((child) => child.tag)).toEqual(["caption", "thead", "tbody"]);
    expect(table.children[0]!.text).toBe("成员");
    const headerCells = table.children[1]!.children[0]!.children;
    expect(headerCells.map((cell) => cell.tag)).toEqual(["th", "th"]);
    expect(headerCells.map((cell) => cell.text)).toEqual(["姓名", "角色"]);
    expect(headerCells.every((cell) => cell.attrs.get("scope") === "col")).toBe(true);
    const tbody = table.children[2]!;
    const firstRow = tbody.children[0]!;
    const firstCell = firstRow.children[0]!;
    expect(tbody.children.map((row) => row.children.map((cell) => cell.text))).toEqual([
      ["Ada", "维护"],
      ["Lin", ""],
    ]);

    engine.patch(id(2), {
      "settings.rows": [["Grace", "Owner"], ["Lin", "QA"], ["New"]],
    });
    expect(tbody.children).toHaveLength(3);
    expect(tbody.children[0]).toBe(firstRow);
    expect(firstRow.children[0]).toBe(firstCell);
    expect(firstCell.text).toBe("Grace");
    expect(tbody.children[2]!.children.map((cell) => cell.text)).toEqual(["New", ""]);

    engine.patch(id(2), { "settings.rows": [] });
    expect(tbody.children).toEqual([]);
    engine.patch(id(2), { "settings.columns": [] });
    expect(table.children[1]!.children).toEqual([]);
    engine.patch(id(2), { "settings.caption": "" });
    expect(table.children[0]!.attrs.get("hidden")).toBe("true");
  });

  it("date：label 包住原生 date 控件，min / max / name / flags 与受控 value 原地更新", () => {
    const { container, engine } = setup(
      rootWith([
        {
          id: id(2),
          kind: "date",
          order: 10,
          settings: {
            label: "截止日期",
            value: "2026-12-20",
            min: "2026-01-01",
            max: "2027-01-01",
            name: "due",
            required: true,
          },
        },
      ]),
      basicKinds,
    );
    const el = byId(container, id(2))!;
    expect(el.tag).toBe("label");
    expect(el.children[0]!.text).toBe("截止日期");
    const input = el.children[1]!;
    expect(input.tag).toBe("input");
    expect(input.attrs.get("type")).toBe("date");
    expect(input.attrs.get("min")).toBe("2026-01-01");
    expect(input.attrs.get("max")).toBe("2027-01-01");
    expect(input.attrs.get("name")).toBe("due");
    expect(input.props.get("value")).toBe("2026-12-20");
    expect(input.props.get("required")).toBe(true);

    engine.patch(id(2), {
      "settings.value": "2027-02-01",
      "settings.disabled": true,
      "settings.required": false,
      "settings.readonly": true,
      "settings.label": "",
    });
    expect(input.props.get("value")).toBe("2027-02-01");
    expect(input.props.get("disabled")).toBe(true);
    expect(input.props.get("required")).toBe(false);
    expect(input.props.get("readOnly")).toBe(true);
    expect(el.attrs.get("data-disabled")).toBe("true");
    expect(el.children[0]!.attrs.get("hidden")).toBe("true");
    expect(el.children[0]!.text).toBe("");
  });

  it("popover：details/summary 原生开合，受控 open 同步 aria-expanded 并可回退", () => {
    const { container, engine } = setup(
      rootWith([
        {
          id: id(2),
          kind: "popover",
          order: 10,
          settings: { label: "筛选" },
          layout: [{ id: id(3), kind: "text", order: 10, settings: { text: "面板内容" } }],
        },
        { id: id(4), kind: "popover", order: 20, settings: { label: "受控", open: true } },
      ]),
      basicKinds,
    );
    const details = byId(container, id(2))!;
    expect(details.tag).toBe("details");
    const summary = details.children[0]!;
    const panel = details.children[1]!;
    expect(summary.tag).toBe("summary");
    expect(summary.children[0]!.text).toBe("筛选");
    expect(summary.attrs.get("aria-controls")).toBe(id(2) + "-panel");
    expect(panel.attrs.get("id")).toBe(id(2) + "-panel");
    expect(textContent(panel.children[0]!)).toBe("面板内容");
    expect(details.attrs.has("open")).toBe(false);
    expect(summary.attrs.has("aria-expanded")).toBe(false);

    const controlled = byId(container, id(4))!;
    expect(controlled.attrs.get("open")).toBe("true");
    expect(controlled.children[0]!.attrs.get("aria-expanded")).toBe("true");
    engine.patch(id(4), { "settings.open": false, "settings.label": "关闭" });
    expect(controlled.attrs.has("open")).toBe(false);
    expect(controlled.children[0]!.attrs.get("aria-expanded")).toBe("false");
    expect(controlled.children[0]!.children[0]!.text).toBe("关闭");
  });

  it("drawer：打开进入宿主模态焦点陷阱、关闭退出，标题可作 aria-labelledby", () => {
    const { container, engine, host } = setup(
      rootWith([{ id: id(2), kind: "drawer", order: 10, settings: { title: "设置抽屉" } }]),
      basicKinds,
    );
    const drawer = byId(container, id(2))!;
    const title = drawer.children[0]!.children[0]!;
    expect(drawer.attrs.get("role")).toBe("dialog");
    expect(drawer.attrs.get("aria-modal")).toBe("true");
    expect(drawer.attrs.get("aria-labelledby")).toBe(id(2) + "-drawer-title");
    expect(title.text).toBe("设置抽屉");
    expect(title.attrs.get("id")).toBe(id(2) + "-drawer-title");
    expect(drawer.attrs.get("data-side")).toBe("end");
    expect(host.modalEntered).toEqual([]);

    engine.patch(id(2), { "settings.open": true });
    expect(drawer.attrs.get("data-open")).toBe("true");
    expect(host.modalEntered).toEqual([drawer]);
    engine.patch(id(2), { "settings.open": true, "settings.side": "start" });
    expect(host.modalEntered).toHaveLength(1);
    expect(drawer.attrs.get("data-side")).toBe("start");
    engine.patch(id(2), { "settings.open": false });
    expect(host.modalExited).toEqual([drawer]);

    const opened = setup(
      rootWith([{ id: id(3), kind: "drawer", order: 10, settings: { open: true, title: "初始打开" } }]),
      basicKinds,
    );
    expect(opened.host.modalEntered).toEqual([byId(opened.container, id(3))!]);
  });

  it("toast：默认 status/polite 实时区；error 升级 alert/assertive，文本和 tone 更新不重建", () => {
    const { container, engine } = setup(
      rootWith([{ id: id(2), kind: "toast", order: 10, settings: { text: "已保存", tone: "success" } }]),
      basicKinds,
    );
    const el = byId(container, id(2))!;
    const text = el.children[0]!;
    expect(el.attrs.get("role")).toBe("status");
    expect(el.attrs.get("aria-live")).toBe("polite");
    expect(el.attrs.get("aria-atomic")).toBe("true");
    expect(el.attrs.get("data-tone")).toBe("success");
    expect(text.text).toBe("已保存");

    engine.patch(id(2), { "settings.tone": "error", "settings.text": "保存失败" });
    expect(el.children[0]).toBe(text);
    expect(text.text).toBe("保存失败");
    expect(el.attrs.get("role")).toBe("alert");
    expect(el.attrs.get("aria-live")).toBe("assertive");
    expect(el.attrs.get("data-tone")).toBe("error");
  });

  it("skeleton：lines 生成/减少线条，variant / animated 落 data-*，默认 aria-hidden", () => {
    const { container, engine } = setup(
      rootWith([
        { id: id(2), kind: "skeleton", order: 10, settings: { variant: "text", lines: 3, animated: true } },
        { id: id(3), kind: "skeleton", order: 20, settings: {} },
      ]),
      basicKinds,
    );
    const skeleton = byId(container, id(2))!;
    expect(skeleton.attrs.get("data-variant")).toBe("text");
    expect(skeleton.attrs.get("data-animated")).toBe("true");
    expect(skeleton.attrs.get("aria-hidden")).toBe("true");
    const bars = skeleton.children[0]!;
    expect(bars.className).toBe("nl-skeleton__bars");
    expect(bars.children).toHaveLength(3);
    expect(bars.children.every((line) => line.className === "nl-skeleton__line")).toBe(true);

    const base = byId(container, id(3))!;
    expect(base.attrs.get("data-variant")).toBe("text");
    expect(base.attrs.has("data-animated")).toBe(false);
    expect(base.children[0]!.children).toHaveLength(1);
    const firstLine = bars.children[0]!;
    engine.patch(id(2), { "settings.lines": 1, "settings.variant": "circle", "settings.animated": false });
    expect(bars.children).toHaveLength(1);
    expect(bars.children[0]).toBe(firstLine);
    expect(skeleton.attrs.get("data-variant")).toBe("circle");
    expect(skeleton.attrs.has("data-animated")).toBe(false);
  });
});

describe("文本 kind 与 layout 子节点共存（P9-01）", () => {
  const CONTAINERS = [
    { node: id(2), name: "text", text: "文本", key: "settings.text" },
    { node: id(3), name: "button", text: "按钮", key: "settings.text" },
    { node: id(4), name: "link", text: "链接", key: "settings.text" },
    { node: id(5), name: "tab", text: "标签", key: "settings.label" },
  ] as const;
  const LAYOUT: Record<string, string[]> = {
    [id(2)]: [id(30), id(31)],
    [id(3)]: [id(32)],
    [id(4)]: [id(33), id(34)],
    [id(5)]: [id(35)],
  };
  const PURE = [
    { node: id(6), text: "纯文本" },
    { node: id(7), text: "纯按钮" },
    { node: id(8), text: "纯链接" },
    { node: id(9), text: "纯标签" },
  ] as const;
  const childIds = (root: FakeEl): Array<string | null> =>
    root.children.slice(1).map((c) => c.attrs.get("data-nl-id") ?? null);

  function compositionDoc(): TreeDocument {
    return {
      schema: "nlframework.tree/1",
      version: 1,
      root: {
        id: id(1),
        kind: "column",
        order: 0,
        layout: [
          {
            id: id(2),
            kind: "text",
            order: 10,
            settings: { text: "文本" },
            layout: [
              { id: id(30), kind: "text", order: 10, settings: { text: "甲" } },
              { id: id(31), kind: "text", order: 20, settings: { text: "乙" } },
            ],
          },
          {
            id: id(3),
            kind: "button",
            order: 20,
            settings: { text: "按钮" },
            layout: [{ id: id(32), kind: "text", order: 10, settings: { text: "丙" } }],
          },
          {
            id: id(4),
            kind: "link",
            order: 30,
            settings: { text: "链接", href: "https://example.com/a" },
            layout: [
              { id: id(33), kind: "text", order: 10, settings: { text: "丁" } },
              { id: id(34), kind: "text", order: 20, settings: { text: "戊" } },
            ],
          },
          {
            id: id(5),
            kind: "tab",
            order: 40,
            settings: { label: "标签", selected: true },
            layout: [{ id: id(35), kind: "text", order: 10, settings: { text: "己" } }],
          },
          { id: id(6), kind: "text", order: 50, settings: { text: "纯文本" } },
          { id: id(7), kind: "button", order: 60, settings: { text: "纯按钮" } },
          { id: id(8), kind: "link", order: 70, settings: { text: "纯链接" } },
          { id: id(9), kind: "tab", order: 80, settings: { label: "纯标签" } },
        ],
      },
    };
  }

  function setupComposition() {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const faults: string[] = [];
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ": " + e.message) });
    engine.install(compositionDoc());
    return { host, container, engine, faults };
  }

  it("初始：文字在内部 span，layout 子节点照常挂上，内部 span 不占节点 id", () => {
    const { container, engine, faults } = setupComposition();
    expect(faults).toEqual([]);
    for (const c of CONTAINERS) {
      const root = byId(container, c.node)!;
      const span = root.children[0]!;
      expect(root.text).toBe("");
      expect(span.tag).toBe("span");
      expect(span.text).toBe(c.text);
      expect(span.attrs.has("data-nl-id")).toBe(false);
      expect(span.attrs.get("data-kind")).toBeUndefined();
      expect(childIds(root)).toEqual(LAYOUT[c.node]);
    }
    expect(engine.store.nodes.size).toBe(15);
    const domIds: string[] = [];
    const walk = (el: FakeEl): void => {
      const nid = el.attrs.get("data-nl-id");
      if (nid) domIds.push(nid);
      for (const child of el.children) walk(child);
    };
    walk(container);
    expect(domIds).toHaveLength(engine.store.nodes.size);
  });

  it("没有 layout 子节点时纯文本照常显示，空文字也保留内部 span", () => {
    const { container, engine, faults } = setupComposition();
    for (const pure of PURE) {
      const root = byId(container, pure.node)!;
      expect(root.children).toHaveLength(1);
      expect(root.children[0]!.tag).toBe("span");
      expect(textContent(root)).toBe(pure.text);
    }
    engine.patch(id(6), { "settings.text": "" });
    expect(faults).toEqual([]);
    expect(textContent(byId(container, id(6))!)).toBe("");
    expect(byId(container, id(6))!.children).toHaveLength(1);
  });

  it("patch 文本：四类 kind 只改文字，根、内部 span、子节点身份与顺序都不变", () => {
    const { container, engine, faults } = setupComposition();
    const before = new Map<string, { root: FakeEl; span: FakeEl; kids: FakeEl[] }>();
    for (const c of CONTAINERS) {
      const root = byId(container, c.node)!;
      before.set(c.node, { root, span: root.children[0]!, kids: root.children.slice(1) });
    }
    for (const c of CONTAINERS) engine.patch(c.node, { [c.key]: c.text + "（新）" });
    expect(faults).toEqual([]);
    for (const c of CONTAINERS) {
      const root = byId(container, c.node)!;
      const old = before.get(c.node)!;
      expect(root).toBe(old.root);
      expect(root.children[0]).toBe(old.span);
      expect(old.span.text).toBe(c.text + "（新）");
      expect(root.children).toHaveLength(old.kids.length + 1);
      old.kids.forEach((kid, i) => expect(root.children[i + 1]).toBe(kid));
      expect(childIds(root)).toEqual(LAYOUT[c.node]);
    }
  });

  it("patch href：链接文字与 layout 子节点仍在，元素身份不变", () => {
    const { container, engine, faults } = setupComposition();
    const link = byId(container, id(4))!;
    const span = link.children[0]!;
    const kids = link.children.slice(1);
    engine.patch(id(4), { "settings.href": "https://example.org/next" });
    expect(faults).toEqual([]);
    expect(byId(container, id(4))).toBe(link);
    expect(link.attrs.get("href")).toBe("https://example.org/next");
    expect(link.children[0]).toBe(span);
    expect(span.text).toBe("链接");
    expect(link.children).toHaveLength(kids.length + 1);
    kids.forEach((kid, i) => expect(link.children[i + 1]).toBe(kid));
    expect(childIds(link)).toEqual(LAYOUT[id(4)]);
  });

  it("空文本：清空后内部 span 与 layout 子节点仍在，也能再写回文字", () => {
    const { container, engine, faults } = setupComposition();
    const spans = new Map<string, FakeEl>();
    const kids = new Map<string, FakeEl[]>();
    for (const c of CONTAINERS) {
      const root = byId(container, c.node)!;
      spans.set(c.node, root.children[0]!);
      kids.set(c.node, root.children.slice(1));
    }
    for (const c of CONTAINERS) engine.patch(c.node, { [c.key]: "" });
    expect(faults).toEqual([]);
    for (const c of CONTAINERS) {
      const root = byId(container, c.node)!;
      expect(root.children[0]).toBe(spans.get(c.node));
      expect(root.children[0]!.text).toBe("");
      expect(childIds(root)).toEqual(LAYOUT[c.node]);
      kids.get(c.node)!.forEach((kid, i) => expect(root.children[i + 1]).toBe(kid));
    }
    engine.patch(id(2), { "settings.text": "写回" });
    expect(byId(container, id(2))!.children[0]!.text).toBe("写回");
    expect(childIds(byId(container, id(2))!)).toEqual(LAYOUT[id(2)]);
  });

  it("增删/重排 layout 子节点：文字部分始终在最前，子节点元素复用", () => {
    const { container, engine, faults } = setupComposition();
    let next = 90;
    for (const c of CONTAINERS) {
      const root = byId(container, c.node)!;
      const span = root.children[0]!;
      const original = root.children.slice(1);
      const first = LAYOUT[c.node]![0]!;
      const addedId = id(next++);
      engine.insert(c.node, { id: addedId, kind: "text", order: 99, settings: { text: "新子节点" } });
      expect(root.children[0]).toBe(span);
      expect(childIds(root)).toEqual([...LAYOUT[c.node]!, addedId]);
      for (const el of original) expect(root.children).toContain(el);

      engine.move(addedId, c.node, undefined, first);
      const added = byId(container, addedId)!;
      expect(root.children[0]).toBe(span);
      expect(root.children[1]).toBe(added);
      expect(childIds(root)).toEqual([addedId, ...LAYOUT[c.node]!]);
      for (const el of original) expect(root.children).toContain(el);

      engine.remove(first);
      expect(root.children[0]).toBe(span);
      expect(root.children).toContain(added);
      expect(childIds(root)).toEqual([addedId, ...LAYOUT[c.node]!.slice(1)]);
      expect(span.text).toBe(c.text);
    }
    expect(faults).toEqual([]);
  });
});
