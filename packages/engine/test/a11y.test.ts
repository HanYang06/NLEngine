import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.ts";
import type { Node, TreeDocument } from "../src/types.ts";
import { FakeHost, byId, type FakeEl } from "./fake-host.ts";
const id = (n: number) => n.toString(16).padStart(16, "0");
function setup(d: TreeDocument) {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: string[] = [];
  const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ":" + e.message) });
  engine.install(d);
  return { host, container, engine, faults };
}
function doc(layout: Node[]): TreeDocument {
  return { schema: "nlframework.tree/1", version: 1, root: { id: id(1), kind: "column", order: 0, layout } };
}
describe("无障碍关联闭环", () => {
  it("节点落稳定 DOM id，labelledBy/describedBy/tab.controls 指向真实存在元素", () => {
    const d = doc([
      { id: id(2), kind: "text", order: 10, settings: { text: "姓名" } },
      { id: id(3), kind: "input", order: 20, a11y: { labelledBy: id(2), describedBy: `${id(2)} ${id(4)}` } },
      { id: id(4), kind: "text", order: 30, settings: { text: "说明" } },
      { id: id(5), kind: "tab", order: 40, settings: { label: "页", controls: id(4) } },
    ]);
    const { container, faults } = setup(d);
    expect(faults).toEqual([]);
    expect(byId(container, id(2))!.attrs.get("id")).toBe(id(2));
    expect(byId(container, id(3))!.attrs.get("aria-labelledby")).toBe(id(2));
    expect(byId(container, id(3))!.attrs.get("aria-describedby")).toBe(`${id(2)} ${id(4)}`);
    expect(byId(container, id(5))!.attrs.get("aria-controls")).toBe(id(4));
  });
  it("不存在的引用在 install 被拒绝；patch 也不允许写成坏引用", () => {
    const bad = doc([{ id: id(2), kind: "input", order: 10, a11y: { labelledBy: id(99) } }]);
    const a = setup(bad);
    expect(a.faults.join("|")).toContain("引用的节点不存在");
    expect(a.engine.node(id(2))).toBeUndefined();
    const b = setup(doc([{ id: id(2), kind: "input", order: 10, a11y: { label: "ok" } }]));
    b.engine.patch(id(2), { "a11y.labelledBy": id(99) });
    expect(b.faults.join("|")).toContain("引用的节点不存在");
    expect(b.engine.node(id(2))!.a11y).toEqual({ label: "ok" });
    expect(byId(b.container, id(2))!.attrs.get("aria-labelledby")).toBeUndefined();
  });
});

describe("标题层级 aria-level（P9-04）", () => {
  it("role=heading + level 1–6 落到 aria-level", () => {
    for (const level of [1, 2, 3, 4, 5, 6] as const) {
      const { container, faults } = setup(
        doc([
          {
            id: id(2),
            kind: "text",
            order: 10,
            settings: { text: "标题" },
            a11y: { role: "heading", level },
          },
        ]),
      );
      expect(faults, String(level)).toEqual([]);
      const el = byId(container, id(2))!;
      expect(el.attrs.get("role")).toBe("heading");
      expect(el.attrs.get("aria-level")).toBe(String(level));
    }
  });

  it("level 只接受 1–6 的整数，非法值 fault 且整棵树不装载", () => {
    for (const bad of [0, 7, 1.5, -1, "2", true] as unknown[]) {
      const { container, faults } = setup(
        doc([
          {
            id: id(2),
            kind: "text",
            order: 10,
            settings: { text: "标题" },
            a11y: { role: "heading", level: bad as never },
          },
        ]),
      );
      expect(faults.join("|"), String(bad)).toContain("a11y.level");
      expect(byId(container, id(2)), String(bad)).toBeUndefined();
    }
  });

  it("patch 可更新与移除 level，非法 patch 不改旧值", () => {
    const { container, engine, faults } = setup(
      doc([
        {
          id: id(2),
          kind: "text",
          order: 10,
          settings: { text: "标题" },
          a11y: { role: "heading", level: 1 },
        },
      ]),
    );
    const el = byId(container, id(2))!;
    expect(el.attrs.get("aria-level")).toBe("1");

    engine.patch(id(2), { "a11y.level": 3 });
    expect(el.attrs.get("aria-level")).toBe("3");
    const before = faults.length;
    engine.patch(id(2), { "a11y.level": 9 });
    expect(faults.length).toBeGreaterThan(before);
    expect(faults.join("|")).toContain("a11y.level");
    expect(engine.node(id(2))!.a11y?.level).toBe(3);
    expect(el.attrs.get("aria-level")).toBe("3");

    engine.patch(id(2), {}, ["a11y.level"]);
    expect(el.attrs.get("aria-level")).toBeUndefined();
    expect(el.attrs.get("role")).toBe("heading");
  });
});
