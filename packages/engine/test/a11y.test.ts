import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.ts";
import type { TreeDocument } from "../src/types.ts";
import { FakeHost, byId, type FakeEl } from "./fake-host.ts";
const id = (n: number) => n.toString(16).padStart(16, "0");
function setup(d: TreeDocument) {
  const host = new FakeHost(); const container = host.create("div") as FakeEl; const faults: string[] = [];
  const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ":" + e.message) });
  engine.install(d);
  return { host, container, engine, faults };
}
function doc(layout: any[]): TreeDocument {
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
    const bad = doc([
      { id: id(2), kind: "input", order: 10, a11y: { labelledBy: id(99) } },
    ]);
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
