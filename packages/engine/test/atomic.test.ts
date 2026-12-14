import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.ts";
import type { OutboundMessage, InboundMessage } from "../src/protocol.ts";
import type { Node, TreeDocument } from "../src/types.ts";
import { FakeHost, byId, textContent, type FakeEl } from "./fake-host.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");
function validDoc(): TreeDocument {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    data: { v: "ok" },
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        { id: id(2), kind: "text", order: 10, settings: { text: "old" }, bind: { text: "v" } },
        { id: id(3), kind: "text", order: 20, settings: { text: "second" } },
      ],
    },
  };
}
function setup() {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: Array<{ code: string; message: string }> = [];
  const out: OutboundMessage[] = [];
  const engine = new Engine({
    host,
    container,
    onFault: (e) => faults.push({ code: e.name, message: e.message }),
  });
  engine.onOutbound((m) => out.push(m));
  engine.receive({ t: "install", doc: validDoc() });
  return { engine, host, container, faults, out };
}
function state(engine: Engine, container: FakeEl): string {
  return JSON.stringify({
    version: engine.version,
    ids: [...engine.store.nodes.keys()],
    node1: engine.node(id(1)),
    node2: engine.node(id(2)),
    node3: engine.node(id(3)),
    text: textContent(byId(container, id(2))!),
    kind2: byId(container, id(2))?.tag,
    domIds: [
      ...Array.from({ length: 4 }, (_, i) => byId(container, id(i + 1))?.attrs.get("data-nl-id") ?? null),
    ],
  });
}

describe("消息预检与原子拒绝", () => {
  it("非法 install 保留旧树、旧版本，并发 resync", () => {
    const { engine, container, faults, out } = setup();
    const before = state(engine, container);
    const bad = validDoc();
    (bad.root.layout![1]!.settings as Record<string, unknown>).text = 42;
    engine.receive({ t: "install", doc: bad, base: 1 });
    expect(faults.some((f) => f.code === "settings")).toBe(true);
    expect(out.some((m) => m.t === "resync" && m.expect === 1)).toBe(true);
    expect(engine.version).toBe(1);
    expect(state(engine, container)).toBe(before);
    expect(textContent(byId(container, id(2))!)).toBe("ok");
  });

  it("非法 patch / insert / remove / move 都被整条拒绝", () => {
    const { engine, container, faults, out } = setup();
    const before = state(engine, container);
    const badMessages: InboundMessage[] = [
      { t: "patch", at: id(2), set: { "settings.text": 5 }, base: 1 },
      {
        t: "insert",
        parent: id(1),
        node: { id: id(99), kind: "text", order: 30, settings: { text: 5 } } as Node,
        base: 1,
      },
      { t: "remove", at: id(999), base: 1 },
      { t: "move", at: id(1), parent: id(2), base: 1 },
    ];
    for (const msg of badMessages) engine.receive(msg);
    expect(faults.length).toBeGreaterThanOrEqual(4);
    expect(out.filter((m) => m.t === "resync")).toHaveLength(4);
    expect(engine.version).toBe(1);
    expect(state(engine, container)).toBe(before);
    engine.receive({ t: "patch", at: id(2), set: { "settings.text": "new" }, base: 1 });
    expect(engine.version).toBe(2);
    expect(textContent(byId(container, id(2))!)).toBe("new");
  });

  it("绑定值类型错误的 data 更新也被拒绝，后续合法数据可用", () => {
    const { engine, container, faults, out } = setup();
    engine.receive({ t: "data", patch: { v: 123 }, base: 1 });
    expect(faults.some((f) => f.code === "settings")).toBe(true);
    expect(out.some((m) => m.t === "resync")).toBe(true);
    expect(engine.version).toBe(1);
    expect((engine as unknown as { data: Record<string, unknown> }).data.v).toBe("ok");
    expect(textContent(byId(container, id(2))!)).toBe("ok");
    engine.receive({ t: "data", patch: { v: "yes" }, base: 1 });
    expect(engine.version).toBe(2);
    expect(textContent(byId(container, id(2))!)).toBe("yes");
  });

  it("未知消息、坏 base 和坏消息体产生 protocol fault 且不改版本", () => {
    const { engine, faults } = setup();
    engine.receive({ t: "bogus" } as unknown as InboundMessage);
    engine.receive({
      t: "patch",
      at: id(2),
      set: { "settings.text": "x" },
      base: "1",
    } as unknown as InboundMessage);
    engine.receive({ t: "patch", at: id(2), set: "bad" } as unknown as InboundMessage);
    expect(faults.filter((f) => f.code === "protocol").length).toBeGreaterThanOrEqual(3);
    expect(engine.version).toBe(1);
  });

  it("直接调用 Engine 方法同样先检查；失败不改旧树", () => {
    const { engine, container, faults } = setup();
    const before = state(engine, container);
    engine.install(validDoc());
    const bad = validDoc();
    (bad.root.layout![0]!.settings as Record<string, unknown>).text = 42;
    engine.install(bad);
    expect(faults.some((f) => f.code === "settings")).toBe(true);
    expect(state(engine, container)).toBe(before);
    engine.insert(id(1), { id: id(99), kind: "text", order: 50, settings: { text: 5 } } as Node);
    engine.remove(id(999));
    engine.applyData({ v: 123 });
    expect(state(engine, container)).toBe(before);
  });
});
