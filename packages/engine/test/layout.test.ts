import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.ts";
import type { TreeDocument } from "../src/types.ts";
import { FakeHost, byId, type FakeEl } from "./fake-host.ts";
const id = (n: number) => n.toString(16).padStart(16, "0");
function setup(slot: Record<string, unknown> | undefined, hidden?: boolean) {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: string[] = [];
  const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ":" + e.message) });
  const d: TreeDocument = {
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "app",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "image",
          order: 10,
          ...(slot === undefined ? {} : { slot: slot as never }),
          ...(hidden === undefined ? {} : { hidden }),
        },
      ],
    },
  };
  engine.install(d);
  return { host, container, engine, faults };
}
describe("slot 盒模型基线", () => {
  it("slot 映射成实际样式（元素级声明），覆盖 app/image 等 kind 的默认规则", () => {
    const { container, faults } = setup({
      size: { width: 200, height: "10rem" },
      minSize: { width: 50 },
      maxSize: { height: 300 },
      padding: 12,
      margin: "1px 2px",
      gap: 8,
      aspectRatio: 2,
      overflow: "hidden",
      grow: 2,
      shrink: 0,
      basis: "50%",
      flow: "row-wrap",
      justify: "between",
      items: "baseline",
      align: "center",
      scroll: "y",
    });
    expect(faults).toEqual([]);
    const el = byId(container, id(2))!;
    expect(Object.fromEntries(el.styles)).toMatchObject({
      width: "200px",
      height: "10rem",
      "min-width": "50px",
      "max-height": "300px",
      padding: "12px",
      margin: "1px 2px",
      gap: "8px",
      "aspect-ratio": "2",
      "flex-grow": "2",
      "flex-shrink": "0",
      "flex-basis": "50%",
      "flex-direction": "row",
      "flex-wrap": "wrap",
      "justify-content": "space-between",
      "align-items": "baseline",
      "align-self": "center",
      "overflow-x": "hidden",
      "overflow-y": "auto",
    });
  });
  it("移除 slot 后实际样式被清掉，回到 kind 默认", () => {
    const { engine, container } = setup({ size: { width: 200 }, padding: 12 });
    const el = byId(container, id(2))!;
    expect(el.styles.get("width")).toBe("200px");
    engine.patch(id(2), { slot: null });
    expect(el.styles.size).toBe(0);
    expect(el.vars.get("--nl-w")).toBeUndefined();
  });
  it("hidden 是不销毁节点的可见性开关", () => {
    const { engine, container } = setup(undefined, true);
    const el = byId(container, id(2))!;
    expect(el.attrs.get("data-nl-hidden")).toBe("true");
    engine.patch(id(2), { hidden: false });
    expect(byId(container, id(2))).toBe(el);
    expect(el.attrs.get("data-nl-hidden")).toBeUndefined();
  });
});
