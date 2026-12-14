import { describe, expect, it } from "vitest";
import { Engine, type EventMessage, type OutboundMessage, type TreeDocument } from "../src/index.ts";
import { FakeHost, byId, textContent, type FakeEl } from "./fake-host.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");

function doc(): TreeDocument {
  return {
    schema: "nlframework.tree/1",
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
          on: { click: "action.parent" },
          layout: [
            { id: id(3), kind: "text", order: 10, settings: { text: "child" } },
            {
              id: id(4),
              kind: "text",
              order: 20,
              on: { click: "action.child" },
              settings: { text: "child2" },
            },
          ],
        },
      ],
    },
    pages: [],
    active: "",
    data: {},
  };
}

function setup() {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: string[] = [];
  const events: EventMessage[] = [];
  const outbound: OutboundMessage[] = [];
  const engine = new Engine({
    host,
    container,
    onFault: (e) => faults.push(e.name + ": " + e.message),
    onEvent: (e) => events.push(e),
  });
  engine.onOutbound((m) => outbound.push(m));
  engine.install(doc());
  return { engine, container, faults, events, outbound };
}

describe("insert", () => {
  it("在父节点下追加一棵新子树", () => {
    const { engine, container, faults } = setup();
    engine.receive({
      t: "insert",
      parent: id(2),
      node: { id: id(5), kind: "text", order: 0, settings: { text: "new" } },
    });

    expect(faults).toEqual([]);
    expect(engine.store.get(id(2))?.children).toEqual([id(3), id(4), id(5)]);
    expect(textContent(byId(container, id(5))!)).toBe("new");
    expect(engine.node(id(5))?.order).toBe(30);
  });

  it("before 指定插入位置，并重排兄弟 order", () => {
    const { engine } = setup();
    engine.receive({
      t: "insert",
      parent: id(2),
      before: id(3),
      node: { id: id(6), kind: "text", order: 0, settings: { text: "first" } },
    });

    expect(engine.store.get(id(2))?.children).toEqual([id(6), id(3), id(4)]);
    expect(engine.node(id(6))?.order).toBe(10);
    expect(engine.node(id(3))?.order).toBe(20);
  });

  it("重复 id / 缺父节点 / before 不属于父节点都报 fault", () => {
    const { engine, faults } = setup();
    engine.receive({ t: "insert", parent: id(2), node: { id: id(3), kind: "text", order: 0 } });
    engine.receive({ t: "insert", parent: id(99), node: { id: id(7), kind: "text", order: 0 } });
    engine.receive({
      t: "insert",
      parent: id(2),
      before: id(99),
      node: { id: id(8), kind: "text", order: 0 },
    });
    expect(faults.length).toBe(3);
    expect(engine.store.get(id(2))?.children).toEqual([id(3), id(4)]);
  });
});

describe("事件冒泡", () => {
  it("子节点没有 handler 时，交给最近的祖先", () => {
    const { engine, events, outbound } = setup();
    engine.dispatch(id(3), "click");

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      nodeId: id(2),
      targetId: id(3),
      action: "action.parent",
    });
    expect(outbound.some((m) => m.t === "event" && m.nodeId === id(2) && m.targetId === id(3))).toBe(true);
  });

  it("子节点自己有 handler 时，仍按 target→root 继续冒泡", () => {
    const { engine, events } = setup();
    engine.dispatch(id(4), "click");

    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ nodeId: id(4), targetId: id(4), action: "action.child" });
    expect(events[1]).toMatchObject({ nodeId: id(2), targetId: id(4), action: "action.parent" });
  });
});

describe("move before", () => {
  it("把节点移到指定兄弟前面，元素复用", () => {
    const { engine, container } = setup();
    const before = byId(container, id(4));
    engine.receive({ t: "move", at: id(4), parent: id(2), before: id(3) });

    expect(engine.store.get(id(2))?.children).toEqual([id(4), id(3)]);
    expect(engine.node(id(4))?.order).toBe(10);
    expect(engine.node(id(3))?.order).toBe(20);
    expect(byId(container, id(4))).toBe(before);
  });
});
