import { describe, expect, it } from "vitest";
import { Engine, defineKind } from "../../engine/src/index.ts";
import { FakeHost, byId, textContent, type FakeEl } from "../../engine/test/fake-host.ts";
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

  it("dir 是节点字段，不进 settings", () => {
    const sdk = new Sdk({ newId: counter() });
    const n = sdk.column({ dir: "rtl" });
    expect(n.dir).toBe("rtl");
    expect(n.settings).toBeUndefined();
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
    // patch 还没回执，所以 move 的基版本是 7 + 1（在途一条）
    expect(sent.at(-1)).toMatchObject({ t: "move", at: "a", parent: "b", before: "c", base: 8 });
  });

  it("异步通道连发多条不会 stale，回执晚到也不回拨版本", () => {
    const sdk = new Sdk({ newId: counter() });
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m)); // 只记录，不回执：模拟异步通道

    const app = sdk.app();
    sdk.install(sdk.document(app));
    sdk.patch(app.id, { class: "x" });
    sdk.data({ feed: [] });
    expect(sent.map((m) => m.base)).toEqual([0, 1, 2]);

    // 第 1 条的回执晚到：只清在途计数，不把版本往回拨
    sdk.receive({ t: "version", v: 1 });
    expect(sdk.version).toBe(1);
    sdk.patch(app.id, { class: "y" });
    expect(sent.at(-1)).toMatchObject({ base: 3 });
  });

  it("resync 以引擎的版本为准，清空在途", () => {
    const sdk = new Sdk({ newId: counter() });
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m));
    sdk.patch("a", {});
    sdk.patch("a", {});

    sdk.receive({ t: "resync", expect: 9 });
    expect(sdk.version).toBe(9);
    sdk.patch("a", {});
    expect(sent.at(-1)).toMatchObject({ base: 9 });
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
    expect(node?.collection?.templates["item"]?.order).toBe(40);
  });
});

type VideoSettings = { src: string; poster?: string };

describe("customNode 自定义 kind", () => {
  it("customNode<Settings> 分配 id、接受任意 kind、透传 settings 与节点字段", () => {
    const sdk = new Sdk({ newId: counter() });
    const n = sdk.customNode<VideoSettings>("video", {
      order: 30,
      class: "hero",
      a11y: { label: "演示视频" },
      settings: { src: "movie.mp4", poster: "cover.png" },
    });
    expect(n.id).toBe("0000000000000001");
    expect(n.kind).toBe("video");
    expect(n.order).toBe(30);
    expect(n.class).toBe("hero");
    expect(n.a11y).toEqual({ label: "演示视频" });
    expect(n.settings).toEqual({ src: "movie.mp4", poster: "cover.png" });

    // 不传 init 也能造；settings 不凭空出现
    const bare = sdk.customNode("video");
    expect(bare.kind).toBe("video");
    expect(bare.id).toBe("0000000000000002");
    expect(bare.settings).toBeUndefined();
  });

  it("类型层：settings 按泛型校验，内置 sdk.node 仍然封闭，init 只收节点字段与 settings", () => {
    const sdk = new Sdk({ newId: counter() });
    const ok = sdk.customNode<VideoSettings>("video", { settings: { src: "a.mp4" } });
    expect(ok.settings).toEqual({ src: "a.mp4" });

    // 仅做类型检查，不实际执行（运行时的非法入参行为另有测试）
    const typeOnly = () => {
      // @ts-expect-error settings.src 必须是 string
      sdk.customNode<VideoSettings>("video", { settings: { src: 1 } });
      // @ts-expect-error settings 不能带泛型里没有的字段
      sdk.customNode<VideoSettings>("video", { settings: { src: "a.mp4", nope: true } });
      // @ts-expect-error 自定义 settings 字段不能平铺在 init 顶层
      sdk.customNode<VideoSettings>("video", { src: "a.mp4" });
      // @ts-expect-error 内置 sdk.node 的 KindName 联合仍然封闭
      sdk.node("video", {});
    };
    expect(typeof typeOnly).toBe("function");
  });

  it("运行时不按内置 KIND_FIELDS 校验 customNode 的 settings", () => {
    const sdk = new Sdk({ newId: counter() });
    // 即使 kind 与内置同名为 button，customNode 也不套 button 的字段契约
    const n = sdk.customNode<{ myFlag: boolean; extra?: string }>("button", {
      settings: { myFlag: true, extra: "保留" },
    });
    expect(n.kind).toBe("button");
    expect(n.settings).toEqual({ myFlag: true, extra: "保留" });

    // 顶层非节点字段仍然报错（自定义 settings 只能放进 settings）
    expect(() => sdk.customNode<VideoSettings>("video", { src: "a.mp4" } as never)).toThrow();
  });

  it("与 defineKind 注册的自定义 kind 经 sdk.document/install 安装到 Engine", () => {
    const video = defineKind({
      name: "video",
      tag: "section",
      baseClass: "nl-video",
      fields: { src: "string", poster: "string" },
      update({ host, node }, h) {
        host.setAttr(h.el, "data-src", String(node.settings?.src ?? ""));
        host.setAttr(h.el, "data-poster", node.settings?.poster ? String(node.settings.poster) : null);
      },
    });
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const faults: string[] = [];
    const engine = new Engine({
      host,
      container,
      kinds: { video },
      onFault: (e) => faults.push(e.name + ":" + e.message),
    });
    const sdk = new Sdk({ newId: counter() });
    sdk.connect((m) => engine.receive(m as never));
    engine.onOutbound((m) => sdk.receive(m as never));

    const player = sdk.customNode<VideoSettings>("video", {
      class: "hero",
      a11y: { label: "演示视频" },
      settings: { src: "movie.mp4", poster: "cover.png" },
    });
    const title = sdk.text({ text: "视频" });
    sdk.install(sdk.document(sdk.column({ layout: [title, player] })));

    expect(faults).toEqual([]);
    const el = byId(container, player.id);
    expect(el).toBeDefined();
    expect(el?.tag).toBe("section");
    expect(el?.attrs.get("data-kind")).toBe("video");
    expect(el?.attrs.get("data-src")).toBe("movie.mp4");
    expect(el?.attrs.get("data-poster")).toBe("cover.png");
    expect(el?.attrs.get("aria-label")).toBe("演示视频");
    expect(el?.className).toContain("hero");
    expect(textContent(byId(container, title.id)!)).toBe("视频");
    expect(engine.node(player.id)?.kind).toBe("video");
    expect(engine.node(player.id)?.settings).toEqual({ src: "movie.mp4", poster: "cover.png" });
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

  it("itemHeight 不是正数直接报错，不产生 NaN/Infinity 切片", () => {
    const sdk = new Sdk();
    expect(() => sdk.windowSlice([1, 2, 3], { offset: 0, viewport: 100, itemHeight: 0 })).toThrow(
      /itemHeight/,
    );
  });
});

describe("订阅", () => {
  it("onX 返回退订函数，offX 也能退订", () => {
    const sdk = new Sdk();
    const seen: string[] = [];
    const onEvent = (e: { nodeId: string; targetId?: string; action: string; value?: string }) =>
      seen.push("event:" + e.nodeId);
    const off = sdk.onEvent(onEvent);
    sdk.receive({ t: "event", nodeId: "a", type: "click", action: "x" });
    off();
    sdk.receive({ t: "event", nodeId: "b", type: "click", action: "x" });
    expect(seen).toEqual(["event:a"]);

    const onFault = (code: string) => seen.push("fault:" + code);
    sdk.onFault(onFault);
    sdk.offFault(onFault);
    sdk.receive({ t: "fault", code: "boom", message: "m" });
    expect(seen).toEqual(["event:a"]);
  });
});
