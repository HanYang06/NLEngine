import { describe, expect, it } from "vitest";
import { Sdk } from "../src/index.ts";

const counter = () => {
  let n = 0;
  return () => (++n).toString(16).padStart(16, "0");
};

describe("SDK 构建器", () => {
  it("sdk.button({ text }) 造出节点，settings 平铺不套壳", () => {
    const sdk = new Sdk({ newId: counter() });
    const n = sdk.button({ text: "保存", variant: "primary", order: 10 });
    expect(n.kind).toBe("button");
    expect(n.order).toBe(10);
    expect(n.id).toHaveLength(16);
    expect(n.settings).toEqual({ text: "保存", variant: "primary" });
  });

  it("每种 kind 都有对应的方法", () => {
    const sdk = new Sdk({ newId: counter() });
    expect(typeof sdk.column).toBe("function");
    expect(typeof sdk.text).toBe("function");
    expect(typeof sdk.app).toBe("function");
  });

  it("契约外的字段当场报错", () => {
    const sdk = new Sdk({ newId: counter() });
    expect(() => sdk.button({ nope: 1 } as never)).toThrow();
  });

  it("泛型 node() 也还能用", () => {
    const sdk = new Sdk({ newId: counter() });
    const n = sdk.node("text", { text: "你好", kind: "title" });
    expect(n.settings).toEqual({ text: "你好", kind: "title" });
  });

  it("collection() 原样带上窗口参数", () => {
    const sdk = new Sdk({ newId: counter() });
    const c = sdk.collection({ source: "feed", key: "id", templates: {}, window: { itemHeight: 20 } });
    expect((c as { window: { itemHeight: number } }).window.itemHeight).toBe(20);
  });
});

describe("窗口切片", () => {
  it("按滚动位置切出看得见的一段", () => {
    const sdk = new Sdk();
    const all = Array.from({ length: 100 }, (_, i) => i);
    const w = sdk.windowSlice(all, { offset: 400, viewport: 200, itemHeight: 20, overscan: 0 });
    expect(w.total).toBe(100);
    expect(w.offset).toBe(20);
    expect(w.items.length).toBe(10);
    expect(w.items[0]).toBe(20);
  });

  it("滚到底不会越界", () => {
    const sdk = new Sdk();
    const all = Array.from({ length: 10 }, (_, i) => i);
    const w = sdk.windowSlice(all, { offset: 9999, viewport: 200, itemHeight: 20, overscan: 3 });
    expect(w.offset + w.items.length).toBeLessThanOrEqual(10);
  });
});
