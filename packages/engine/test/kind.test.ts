import { describe, expect, it } from "vitest";
import { Engine, defineKind, type TreeDocument } from "../src/index.ts";
import { FakeHost, byId, type FakeEl } from "./fake-host.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");

function setup() {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: string[] = [];
  let destroyed = 0;
  const stat = defineKind({
    name: "stat",
    baseClass: "stat",
    fields: { label: "string", active: "boolean" },
    create({ host: h }) {
      const el = h.create("section");
      const label = h.create("span");
      h.insert(el, label, null);
      return { el, container: el, parts: { label } };
    },
    update({ host: h, node }, handle) {
      h.setText(handle.parts.label, String(node.settings?.label ?? ""));
    },
    destroy() {
      destroyed++;
    },
  });
  const engine = new Engine({
    host,
    container,
    kinds: { stat },
    onFault: (e) => faults.push(e.name + ": " + e.message),
  });
  return {
    engine,
    container,
    faults,
    get destroyed() {
      return destroyed;
    },
  };
}

function doc(): TreeDocument {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [{ id: id(2), kind: "stat", order: 10, settings: { label: "A", active: true } }],
    },
    pages: [],
    active: "",
    data: {},
  };
}

describe("defineKind", () => {
  it("自动补公共属性、class、boolean data-* 和自定义 settings 校验", () => {
    const ctx = setup();
    ctx.engine.install(doc());
    const el = byId(ctx.container, id(2))!;

    expect(ctx.faults).toEqual([]);
    expect(el.tag).toBe("section");
    expect(el.className).toBe("stat");
    expect(el.attrs.get("data-kind")).toBe("stat");
    expect(el.attrs.get("data-active")).toBe("true");
    expect(el.children[0]?.text).toBe("A");
  });

  it("自定义 settings 越界 / 类型不对会报 fault", () => {
    const ctx = setup();
    const bad = doc();
    (bad.root.layout![0]!.settings as Record<string, unknown>).nope = 1;
    ctx.engine.install(bad);
    expect(ctx.faults.join("|")).toContain("不在契约里");

    const badType = doc();
    (badType.root.layout![0]!.settings as Record<string, unknown>).active = "yes";
    ctx.engine.install(badType);
    expect(ctx.faults.join("|")).toContain("类型不对");
  });

  it("destroy 在 remove / replace-kind 时被调用", () => {
    const ctx = setup();
    ctx.engine.install(doc());
    ctx.engine.remove(id(2));
    expect(ctx.destroyed).toBe(1);

    const ctx2 = setup();
    ctx2.engine.install(doc());
    ctx2.engine.replace(id(2), { id: id(2), kind: "text", order: 10, settings: { text: "x" } });
    expect(ctx2.destroyed).toBe(1);
  });

  it("重新 install 时先卸载旧树（destroy 被调用）", () => {
    const ctx = setup();
    ctx.engine.install(doc());
    expect(ctx.destroyed).toBe(0);
    ctx.engine.install(doc());
    expect(ctx.destroyed).toBe(1);
  });

  it("installChunked 重装同样先卸载", async () => {
    const ctx = setup();
    await ctx.engine.installChunked(doc());
    await ctx.engine.installChunked(doc());
    expect(ctx.destroyed).toBe(1);
  });
});
