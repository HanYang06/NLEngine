import { describe, expect, it } from "vitest";
import { Engine, type Collection, type EventMessage, type TreeDocument } from "../src/index.ts";
import { FakeHost, type FakeEl } from "./fake-host.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");

interface FeedItem {
  id: string;
  title: string;
}

function feedDoc(
  items: FeedItem[] = [
    { id: "a", title: "one" },
    { id: "b", title: "two" },
  ],
): TreeDocument {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      on: { click: "root.click" },
      layout: [
        {
          id: id(2),
          kind: "list",
          order: 10,
          collection: {
            source: "feed",
            key: "id",
            templates: {
              item: {
                id: id(3),
                kind: "column",
                order: 0,
                on: { click: "row.click" },
                layout: [
                  {
                    id: id(4),
                    kind: "button",
                    order: 10,
                    settings: { text: "" },
                    bind: { text: "item.title" },
                    on: { click: "button.click" },
                  },
                ],
              },
            },
          },
        },
      ],
    },
    data: { feed: items },
  };
}

function setup(doc: TreeDocument = feedDoc()) {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: string[] = [];
  const events: EventMessage[] = [];
  const outbound: unknown[] = [];
  let n = 100;
  const engine = new Engine({
    host,
    container,
    onFault: (e) => faults.push(e.name + ": " + e.message),
    onEvent: (e) => events.push(e),
    newId: () => (n++).toString(16).padStart(16, "0"),
  });
  engine.onOutbound((m) => {
    if (m.t === "event") outbound.push(m);
  });
  engine.install(doc);
  return { engine, container, events, outbound, faults };
}

function instanceRoots(engine: Engine, collectionId: string = id(2)): string[] {
  return [...engine.store.get(collectionId)!.children];
}

describe("集合实例的事件身份", () => {
  it("实例内的事件带 collectionId 和 itemKey，冒泡到集合外也保留", () => {
    const { engine, events, outbound, faults } = setup();
    expect(faults).toEqual([]);
    const rootId = instanceRoots(engine)[0]!;
    const buttonId = engine.store.get(rootId)!.children[0]!;

    engine.dispatch(buttonId, "click");
    expect(events.map((e) => e.action)).toEqual(["button.click", "row.click", "root.click"]);
    for (const e of events) {
      expect(e).toMatchObject({ collectionId: id(2), itemKey: "a" });
    }
    expect(events[0]).toMatchObject({ nodeId: buttonId, targetId: buttonId });
    expect(events[2]).toMatchObject({ nodeId: id(1), targetId: buttonId });
    expect(outbound).toHaveLength(3);
    expect(outbound[0]).toMatchObject({ t: "event", collectionId: id(2), itemKey: "a" });

    engine.dispatch(id(1), "click");
    const outside = events[events.length - 1]!;
    expect(outside).toMatchObject({ nodeId: id(1), targetId: id(1), action: "root.click" });
    expect("collectionId" in outside).toBe(false);
    expect("itemKey" in outside).toBe(false);
  });

  it("数据重排后同一条目的事件仍是同一个 itemKey，节点也保持复用", () => {
    const { engine, events } = setup();
    const [rootA, rootB] = instanceRoots(engine);
    const targetA = engine.store.get(rootA!)!.children[0]!;
    engine.dispatch(targetA, "click");
    const before = events.find((e) => e.action === "button.click")!;
    expect(before).toMatchObject({ nodeId: targetA, itemKey: "a", collectionId: id(2) });

    engine.applyData({
      feed: [
        { id: "b", title: "two" },
        { id: "a", title: "one" },
      ],
    });
    expect(instanceRoots(engine)).toEqual([rootB, rootA]);
    expect(engine.store.get(rootA!)!.children[0]).toBe(targetA);

    const count = events.length;
    engine.dispatch(targetA, "click");
    const after = events.slice(count).find((e) => e.action === "button.click")!;
    expect(after).toMatchObject({ nodeId: targetA, itemKey: "a", collectionId: id(2) });
    expect(after.itemKey).toBe(before.itemKey);
  });

  it("嵌套集合的事件带最近一层集合的 id 与条目 key", () => {
    const d = feedDoc([{ id: "a", title: "one" }]);
    const outer = d.root.layout![0] as unknown as { collection: Collection };
    outer.collection = {
      source: "feed",
      key: "id",
      templates: {
        item: {
          id: id(3),
          kind: "column",
          order: 0,
          on: { click: "outer.row" },
          layout: [
            { id: id(4), kind: "text", order: 10, settings: { text: "" }, bind: { text: "item.title" } },
            {
              id: id(5),
              kind: "list",
              order: 20,
              collection: {
                source: "tags",
                key: "id",
                templates: {
                  tag: {
                    id: id(6),
                    kind: "button",
                    order: 0,
                    settings: { text: "" },
                    bind: { text: "item.title" },
                    on: { click: "inner.click" },
                  },
                },
              },
            },
          ],
        },
      },
    };
    (d.data as Record<string, unknown>).tags = [{ id: "t1", title: "inner" }];
    const { engine, events, faults } = setup(d);
    expect(faults).toEqual([]);
    const outerRoot = instanceRoots(engine)[0]!;
    const innerListId = engine.store.get(outerRoot)!.children[1]!;
    const innerList = engine.store.get(innerListId)!;
    const innerButton = innerList.children[0]!;

    const before = events.length;
    engine.dispatch(innerButton, "click");
    expect(events[before]).toMatchObject({ collectionId: innerListId, itemKey: "t1" });

    const afterInner = events.length;
    engine.dispatch(outerRoot, "click");
    expect(events[afterInner]).toMatchObject({ collectionId: id(2), itemKey: "a" });
  });
});
