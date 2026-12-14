import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.ts";
import type { TreeDocument } from "../src/types.ts";
import { FakeHost, byId, type FakeEl } from "./fake-host.ts";
const id = (n: number) => n.toString(16).padStart(16, "0");
describe("grid / 定位", () => {
  it("grid kind 写 grid-template-*，子项用 slot 放置", () => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const faults: string[] = [];
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ":" + e.message) });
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
            kind: "grid",
            order: 10,
            settings: {
              columns: "repeat(auto-fill, minmax(200px, 1fr))",
              rows: "auto",
              areas: '"a b"',
              auto_flow: "row dense",
              auto_rows: "minmax(20px, auto)",
              auto_columns: "1fr",
            },
            layout: [
              {
                id: id(3),
                kind: "text",
                order: 10,
                settings: { text: "A" },
                slot: { gridColumn: "1 / span 2", gridRow: "2", gridArea: "a", justifySelf: "end" },
              },
            ],
          },
        ],
      },
    };
    engine.install(d);
    expect(faults).toEqual([]);
    const grid = byId(container, id(2))!;
    expect(grid.styles.get("display")).toBe("grid");
    expect(grid.styles.get("grid-template-columns")).toBe("repeat(auto-fill, minmax(200px, 1fr))");
    expect(grid.styles.get("grid-auto-flow")).toBe("row dense");
    const child = byId(container, id(3))!;
    expect(child.styles.get("grid-column")).toBe("1 / span 2");
    expect(child.styles.get("grid-row")).toBe("2");
    expect(child.styles.get("grid-area")).toBe("a");
    expect(child.styles.get("justify-self")).toBe("end");
  });
  it("position / 四边 / zIndex 落到元素级样式", () => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container });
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
            kind: "text",
            order: 10,
            settings: { text: "x" },
            slot: { position: "absolute", top: 0, right: "10%", bottom: "auto", left: 5, zIndex: 7 },
          },
        ],
      },
    };
    engine.install(d);
    const el = byId(container, id(2))!;
    expect(el.styles.get("position")).toBe("absolute");
    expect(el.styles.get("top")).toBe("0px");
    expect(el.styles.get("right")).toBe("10%");
    expect(el.styles.get("bottom")).toBe("auto");
    expect(el.styles.get("left")).toBe("5px");
    expect(el.styles.get("z-index")).toBe("7");
  });
});
