import { describe, expect, it } from "vitest";
import { Sdk, type Up } from "../src/index.ts";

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

  it("基础组件包的 kind 也有带类型的方法，同名 settings 字段优先", () => {
    const sdk = new Sdk({ newId: counter() });
    const card = sdk.card({ title: "标题", meta: "12:30", text: "正文" });
    expect(card.kind).toBe("card");
    // title 在契约里是 settings 字段，不会被当成节点级标题吞掉
    expect(card.settings).toEqual({ title: "标题", meta: "12:30", text: "正文" });
    expect(card.title).toBeUndefined();

    expect(sdk.panel().kind).toBe("panel");
    expect(sdk.split().kind).toBe("split");
    expect(sdk.item({ meta: "刚刚" }).settings).toEqual({ meta: "刚刚" });
  });

  it("collection() 原样带上窗口参数", () => {
    const sdk = new Sdk({ newId: counter() });
    const c = sdk.collection({ source: "feed", key: "id", templates: {}, window: { itemHeight: 20 } });
    expect((c as { window: { itemHeight: number } }).window.itemHeight).toBe(20);
  });
});

describe("消息", () => {
  it("自动带 base，move 支持 before", () => {
    const sdk = new Sdk();
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m));

    sdk.install(sdk.document(sdk.app()));
    expect(sent[0]).toMatchObject({ t: "install", base: 0 });

    sdk.receive({ t: "version", v: 7 });
    sdk.patch("a", { class: "x" });
    expect(sent.at(-1)).toMatchObject({ t: "patch", at: "a", base: 7 });

    sdk.move("a", "b", undefined, "c");
    expect(sent.at(-1)).toMatchObject({ t: "move", at: "a", parent: "b", before: "c", base: 7 });
  });
});

describe("节点顺序", () => {
  it("node() 不再默认 order，document() 按 layout 补 10/20/30", () => {
    const sdk = new Sdk({ newId: counter() });
    const a = sdk.text({ text: "a" });
    const b = sdk.text({ text: "b" });
    expect(a.order).toBeUndefined();

    const doc = sdk.document(sdk.column({ layout: [a, b] }));
    expect(doc.root.order).toBe(10);
    expect(doc.root.layout?.map((n) => n.order)).toEqual([10, 20]);
  });

  it("写出来的 order 保持不变，集合模板也补", () => {
    const sdk = new Sdk({ newId: counter() });
    const template = sdk.text({ order: 40, bind: { text: "item.title" } });
    const list = sdk.list({
      collection: sdk.collection({ source: "feed", key: "id", templates: { item: template } }),
    });
    const doc = sdk.document(sdk.app({ layout: [list] }));
    const node = doc.root.layout?.[0];
    expect(node?.order).toBe(10);
    expect(node?.collection?.templates.item.order).toBe(40);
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
