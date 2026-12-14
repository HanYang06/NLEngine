import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.ts";
import type { Node, TreeDocument } from "../src/types.ts";
import { FakeHost, byId, textContent, type FakeEl } from "./fake-host.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");
function leaf(n: number, text: string): Node {
  return { id: id(n), kind: "text", order: n * 10, settings: { text } };
}
function basicDoc(): TreeDocument {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    data: {},
    root: { id: id(1), kind: "column", order: 0, layout: [leaf(2, "A"), leaf(3, "B")] },
  };
}
function collectionDoc(data: Record<string, unknown> = {}): TreeDocument {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    data,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "list",
          order: 10,
          collection: {
            source: "items",
            key: "id",
            templates: {
              row: { id: id(10), kind: "text", order: 0, bind: { text: "item.title" } },
            },
          },
        },
      ],
    },
  };
}
function setup(d: TreeDocument = basicDoc()) {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: string[] = [];
  const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ":" + e.message) });
  engine.install(d);
  return { host, container, engine, faults };
}
function assertInvariants(engine: Engine): void {
  for (const [key, rec] of engine.store.nodes) {
    expect(rec.node.id).toBe(key);
    for (const cid of rec.children) {
      const child = engine.store.get(cid);
      expect(child, "child " + cid + " exists").toBeDefined();
      expect(child!.parent).toBe(key);
    }
    if (rec.parent !== null) {
      const parent = engine.store.get(rec.parent);
      expect(parent, "parent of " + key).toBeDefined();
      expect(parent!.children).toContain(key);
    }
    if (rec.handle) {
      expect((rec.handle.el as FakeEl).attrs.get("data-nl-id")).toBe(rec.node.id);
    }
  }
  for (const cid of engine["collections"] as Set<string>) {
    expect(engine.store.get(cid)?.node.collection, "collection " + cid).toBeDefined();
  }
  for (const pid of engine["pageIds"] as Set<string>) expect(engine.store.get(pid)).toBeDefined();
}

describe("结构不变量与索引", () => {
  it("replace 保留静态 bind，之后的数据更新仍生效", () => {
    const d = basicDoc();
    d.data = { v: "first" };
    d.root.layout![0] = { id: id(2), kind: "text", order: 10, settings: { text: "x" }, bind: { text: "v" } };
    const { engine, container } = setup(d);
    expect(textContent(byId(container, id(2))!)).toBe("first");
    engine.replace(id(2), {
      id: id(2),
      kind: "text",
      order: 10,
      settings: { text: "ignored" },
      bind: { text: "v" },
    });
    expect(engine.node(id(2))!.bind).toEqual({ text: "v" });
    engine.applyData({ v: "second" });
    expect(textContent(byId(container, id(2))!)).toBe("second");
  });

  it("replace 到 collection 会登记索引，换回普通节点会清理并移除旧实例", () => {
    const d = collectionDoc({ items: [{ id: "a", title: "一" }] });
    d.root.layout![0] = { id: id(2), kind: "text", order: 10, settings: { text: "plain" } };
    const { engine, container } = setup(d);
    engine.replace(id(2), {
      id: id(2),
      kind: "list",
      order: 10,
      collection: {
        source: "items",
        key: "id",
        templates: { row: { id: id(10), kind: "text", order: 0, bind: { text: "item.title" } } },
      },
    });
    const list = byId(container, id(2))!;
    expect(list.children).toHaveLength(1);
    expect((engine as unknown as { collections: Set<string> }).collections.has(id(2))).toBe(true);
    engine.applyData({
      items: [
        { id: "a", title: "一" },
        { id: "b", title: "二" },
      ],
    });
    expect(list.children).toHaveLength(2);
    engine.replace(id(2), { id: id(2), kind: "text", order: 10, settings: { text: "again" } });
    expect((engine as unknown as { collections: Set<string> }).collections.has(id(2))).toBe(false);
    expect(engine.store.nodes.size).toBe(2);
    expect(() => engine.applyData({ items: [{ id: "c", title: "三" }] })).not.toThrow();
    assertInvariants(engine);
  });

  it("replace 借用外部节点 id、重复 id 都被拒绝且不改树", () => {
    const { engine, container, faults } = setup();
    const before = JSON.stringify([...engine.store.nodes.keys()]);
    engine.replace(id(2), { id: id(2), kind: "column", order: 10, layout: [leaf(3, "borrowed")] });
    expect(faults.join("|")).toContain("不能借用其他位置的节点");
    engine.replace(id(2), { id: id(2), kind: "column", order: 10, layout: [leaf(5, "a"), leaf(5, "b")] });
    expect(faults.join("|")).toContain("id 重复");
    expect(JSON.stringify([...engine.store.nodes.keys()])).toBe(before);
    expect(engine.node(id(2))!.kind).toBe("text");
    expect(textContent(byId(container, id(2))!)).toBe("A");
  });

  it("insert 的新子树不能含已有/重复 id", () => {
    const { engine, faults } = setup();
    engine.insert(id(1), { id: id(20), kind: "column", order: 30, layout: [leaf(3, "x")] });
    expect(faults.join("|")).toContain("节点已存在");
    engine.insert(id(1), { id: id(21), kind: "column", order: 30, layout: [leaf(22, "a"), leaf(22, "b")] });
    expect(faults.join("|")).toContain("节点已存在");
    expect(engine.node(id(20))).toBeUndefined();
    expect(engine.node(id(21))).toBeUndefined();
  });

  it("collection key 缺失或重复会拒绝 install / data，错误数据不落地", () => {
    const a = setup(collectionDoc({ items: [{ title: "no key" }] }));
    expect(a.faults.join("|")).toContain("集合 key 缺失");
    expect(a.engine.node(id(2))).toBeUndefined();
    const b = setup(
      collectionDoc({
        items: [
          { id: "a", title: "一" },
          { id: "a", title: "二" },
        ],
      }),
    );
    expect(b.faults.join("|")).toContain("集合 key 重复");
    expect(b.engine.node(id(2))).toBeUndefined();
    const c = setup(collectionDoc({ items: [{ id: "a", title: "一" }] }));
    const before = JSON.stringify(c.engine["data"]);
    c.engine.receive({
      t: "data",
      patch: { items: [{ id: "x", title: "x" }, { title: "missing" }] },
      base: 0,
    });
    expect(c.faults.join("|")).toContain("集合 key 缺失");
    expect(c.engine.version).toBe(0);
    expect(JSON.stringify(c.engine["data"])).toBe(before);
    expect(byId(c.container, id(2))!.children).toHaveLength(1);
  });

  it("collection 生成的实例和子树不能被手动结构修改", () => {
    const { engine, container, faults } = setup(collectionDoc({ items: [{ id: "a", title: "一" }] }));
    const childId = byId(container, id(2))!.children[0]!.attrs.get("data-nl-id")!;
    engine.remove(childId);
    engine.replace(childId, { id: childId, kind: "text", order: 10, settings: { text: "x" } });
    engine.insert(childId, leaf(30, "nested"));
    expect(faults.filter((f) => f.startsWith("collection:")).length).toBeGreaterThanOrEqual(3);
    expect(engine.store.get(childId)).toBeDefined();
    expect(byId(container, id(2))!.children).toHaveLength(1);
    assertInvariants(engine);
  });

  it("activate 只能切到 pages 声明过的节点", () => {
    const d = basicDoc();
    d.root.layout!.push({ id: id(4), kind: "column", order: 40 });
    d.pages = [{ id: id(2), title: "A", route: "/a" }];
    d.active = id(2);
    const { engine, faults } = setup(d);
    expect(engine.currentPage).toBe(id(2));
    engine.activate(id(4));
    expect(faults.join("|")).toContain("未在 pages 声明");
    expect(engine.currentPage).toBe(id(2));
  });
});

describe("固定种子结构操作序列", () => {
  it("合法操作后不变量始终成立", () => {
    const { engine, faults } = setup();
    let seed = 123456789;
    const rnd = (): number => (seed = (seed * 1664525 + 1013904223) >>> 0) / 0x100000000;
    let next = 100;
    const leaves = new Set<string>([id(2), id(3)]);
    for (let step = 0; step < 60; step++) {
      const ids = [...leaves];
      const pick = ids[Math.floor(rnd() * ids.length)] ?? id(2);
      const op = Math.floor(rnd() * 5);
      if (op === 0) engine.patch(pick, { "settings.text": "v" + step });
      else if (op === 1 && leaves.size < 9) {
        const nid = id(next++);
        engine.insert(id(1), leaf(next - 1, "new" + step));
        leaves.add(nid);
      } else if (op === 2 && leaves.size > 1) {
        const before = ids.find((x) => x !== pick);
        engine.move(pick, id(1), undefined, before);
      } else if (op === 3 && leaves.size > 1) {
        engine.remove(pick);
        leaves.delete(pick);
      } else {
        engine.replace(pick, leaf(Number.parseInt(pick, 16), "r" + step));
      }
      assertInvariants(engine);
    }
    expect(faults).toEqual([]);
  });
});
