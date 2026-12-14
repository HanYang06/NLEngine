import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.ts";
import { FakeHost, byId, textContent } from "./fake-host.ts";
import {
  getPath,
  getSegs,
  mergePatchInPlace,
  setPath,
  setSegs,
  unsafeDataKey,
  unsafePathSegment,
} from "../src/store.ts";
import type { TreeDocument } from "../src/types.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");

function doc(): TreeDocument {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    data: { safe: { value: "ok" } },
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        { id: id(2), kind: "text", order: 10, settings: { text: "bound" }, bind: { text: "safe.value" } },
        { id: id(3), kind: "text", order: 20, settings: { text: "plain" } },
      ],
    },
  };
}

function setup(): {
  engine: Engine;
  host: FakeHost;
  container: unknown;
  faults: Array<{ code: string; message: string }>;
} {
  const host = new FakeHost();
  const container = host.create("div");
  const faults: Array<{ code: string; message: string }> = [];
  const engine = new Engine({
    host,
    container,
    onFault: (e) => faults.push({ code: e.name, message: e.message }),
  });
  engine.install(doc());
  return { engine, host, container, faults };
}

describe("路径与数据安全", () => {
  it("路径读取只认自有属性，不沿原型链走", () => {
    const inherited = Object.create({ leak: "nope" }) as Record<string, unknown>;
    expect(getPath(inherited, "leak")).toBeUndefined();
    expect(getSegs(inherited, ["leak"])).toBeUndefined();
    expect(unsafePathSegment("a.__proto__.b")).toBe("__proto__");
    expect(unsafePathSegment("a.b.c")).toBeNull();
  });

  it("写入与合并拒绝原型链路径，不污染 Object.prototype", () => {
    expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);
    const target: Record<string, unknown> = {};
    expect(() => setPath(target, "__proto__.polluted", true)).toThrow();
    expect(() => setSegs(target, ["constructor", "prototype", "polluted"], true)).toThrow();
    expect(() => mergePatchInPlace(target, JSON.parse('{"__proto__":{"polluted":true}}'))).toThrow();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(unsafeDataKey(JSON.parse('{"a":{"__proto__":{"z":1}}}'))).toBe("__proto__");
  });

  it("非法 data / patch / bind 产生 path fault 且不改变数据", () => {
    const { engine, container, faults } = setup();
    const before = JSON.stringify(engine.node(id(2)));
    engine.receive({ t: "data", patch: JSON.parse('{"__proto__":{"polluted":true}}') });
    expect(faults.some((f) => f.code === "path")).toBe(true);
    expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);
    expect(engine.node(id(2))!.settings?.text).toBe("ok");
    expect(textContent(byId(container as never, id(2))!)).toBe("ok");

    engine.patch(id(2), { "__proto__.polluted": true });
    expect(faults.filter((f) => f.code === "path").length).toBeGreaterThanOrEqual(2);
    expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);
    expect(JSON.stringify(engine.node(id(2)))).toBe(before);
  });

  it("静态 bind 也不能通过危险路径污染原型", () => {
    const host = new FakeHost();
    const container = host.create("div");
    const faults: string[] = [];
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name) });
    const d = doc();
    d.data = { ok: "yes" };
    d.root.layout![0] = {
      id: id(2),
      kind: "text",
      order: 10,
      settings: { text: "bad" },
      bind: { text: "__proto__.polluted" },
    };
    engine.install(d);
    expect(faults).toContain("path");
    expect(Object.hasOwn(Object.prototype, "polluted")).toBe(false);
  });
});
