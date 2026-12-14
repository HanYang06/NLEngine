import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.ts";
import type { TreeDocument } from "../src/types.ts";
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

describe("焦点、换页与模态生命周期", () => {
  it("换页保存并恢复 checkbox 内部 input 的真实焦点", () => {
    const d: TreeDocument = {
      schema: "nlframework.tree/1",
      version: 1,
      data: {},
      pages: [
        { id: id(2), title: "A", route: "/a" },
        { id: id(4), title: "B", route: "/b" },
      ],
      active: id(2),
      root: {
        id: id(1),
        kind: "column",
        order: 0,
        layout: [
          {
            id: id(2),
            kind: "column",
            order: 10,
            layout: [{ id: id(3), kind: "checkbox", order: 10, settings: { label: "同意" } }],
          },
          {
            id: id(4),
            kind: "column",
            order: 20,
            layout: [{ id: id(5), kind: "text", order: 10, settings: { text: "B" } }],
          },
        ],
      },
    };
    const { host, container, engine } = setup(d);
    const checkbox = byId(container, id(3))!;
    const inner = checkbox.children[0]!;
    expect(inner.tag).toBe("input");
    host.focused = inner;
    engine.activate(id(4));
    host.focused = null;
    engine.activate(id(2));
    expect(host.focused).toBe(inner);
  });

  it("安装时就 open 的模态在挂载之后才 enterModal", () => {
    const d: TreeDocument = {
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
            settings: { open: true },
            layout: [{ id: id(3), kind: "button", order: 10, settings: { text: "ok" } }],
          },
        ],
      },
    };
    const { host, container } = setup(d);
    const modal = byId(container, id(2))!;
    expect(host.modalEntered).toContain(modal);
    expect(host.modalEntered).toHaveLength(1);
  });

  it("focus 命令能给 checkbox 内部 input 焦点，scrollTo 能滚动目标", () => {
    const d: TreeDocument = {
      schema: "nlframework.tree/1",
      version: 1,
      root: {
        id: id(1),
        kind: "column",
        order: 0,
        layout: [
          { id: id(2), kind: "checkbox", order: 10, settings: { label: "同意" } },
          {
            id: id(3),
            kind: "column",
            order: 20,
            slot: { scroll: "y" },
            layout: [{ id: id(4), kind: "text", order: 10, settings: { text: "x" } }],
          },
        ],
      },
    };
    const { host, container, engine, faults } = setup(d);
    engine.receive({ t: "focus", at: id(2) });
    const box = byId(container, id(2))!;
    expect(host.focused).toBe(box.children[0]);
    engine.scrollTo(id(3), 4, 30);
    expect(byId(container, id(3))!.scroll).toEqual({ x: 4, y: 30 });
    engine.receive({ t: "focus", at: id(999) });
    expect(faults.join("|")).toContain("focus 失败");
  });
});
