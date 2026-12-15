import { describe, expect, it } from "vitest";
import { Engine } from "../src/index.ts";
import { FakeHost, byId, type FakeEl } from "./fake-host.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");

function directionDoc(dir: string = "rtl") {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      dir,
      layout: [
        { id: id(2), kind: "text", order: 10, settings: { text: "甲" } },
        { id: id(3), kind: "text", order: 20, dir: "ltr", settings: { text: "乙" } },
      ],
    },
  };
}

function setup() {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: string[] = [];
  const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + "：" + e.message) });
  return { container, engine, faults };
}

describe("dir / 书写方向", () => {
  it("根节点的 dir 落成属性，子节点可覆盖，patch 能切换或移除", () => {
    const { container, engine, faults } = setup();
    engine.install(directionDoc() as never);
    expect(faults).toEqual([]);
    const root = byId(container, id(1))!;
    expect(root.attrs.get("dir")).toBe("rtl");
    expect(byId(container, id(2))!.attrs.has("dir")).toBe(false);
    expect(byId(container, id(3))!.attrs.get("dir")).toBe("ltr");

    engine.patch(id(1), { dir: "ltr" });
    expect(root.attrs.get("dir")).toBe("ltr");
    engine.patch(id(1), {}, ["dir"]);
    expect(root.attrs.has("dir")).toBe(false);
  });

  it("非法 dir 在 install 和 patch 都被拒绝", () => {
    const bad = setup();
    bad.engine.install(directionDoc("sideways") as never);
    expect(bad.faults.join("|")).toContain("dir 只能是 ltr / rtl / auto");
    expect(byId(bad.container, id(1))).toBeUndefined();

    const good = setup();
    good.engine.install(directionDoc() as never);
    good.engine.patch(id(1), { dir: "sideways" as never });
    expect(good.faults.join("|")).toContain("dir 只能是 ltr / rtl / auto");
    expect(byId(good.container, id(1))!.attrs.get("dir")).toBe("rtl");
  });
});
