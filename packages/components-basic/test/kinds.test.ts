import { describe, expect, it } from "vitest";
import { Engine } from "../../engine/src/index.ts";
import { FakeHost, byId, type FakeEl } from "../../engine/test/fake-host.ts";
import { BASIC_KIND_FIELDS, BASIC_KIND_NAMES } from "../src/generated/kinds.ts";
import { basicKinds } from "../src/index.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");

function doc() {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    pages: [],
    active: "",
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "card",
          order: 10,
          settings: { title: "标题", meta: "12:30", text: "正文" },
        },
        { id: id(3), kind: "item", order: 20, settings: { title: "条目", meta: "刚刚" } },
        { id: id(4), kind: "panel", order: 30 },
        { id: id(5), kind: "split", order: 40 },
      ],
    },
    data: {},
  };
}

function setup() {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: string[] = [];
  const engine = new Engine({
    host,
    container,
    kinds: basicKinds,
    onFault: (e) => faults.push(e.name + "：" + e.message),
  });
  return { host, container, engine, faults };
}

describe("基础组件包", () => {
  it("注册表与 kinds.json 的 basic 段一一对应，字段表来自生成", () => {
    expect(Object.keys(basicKinds).sort()).toEqual([...BASIC_KIND_NAMES].sort());
    for (const [name, kind] of Object.entries(basicKinds)) {
      expect(kind.fields, name).toEqual(BASIC_KIND_FIELDS[name as keyof typeof BASIC_KIND_FIELDS]);
    }
  });

  it("card：标题/时间/正文进各自分区，根是 article", () => {
    const { container, engine, faults } = setup();
    engine.install(doc() as never);
    expect(faults).toEqual([]);

    const card = byId(container, id(2))!;
    expect(card.tag).toBe("article");
    expect(card.className).toContain("nl-card");
    const head = card.children[0]!;
    expect(head.tag).toBe("header");
    expect(head.children[0]!.text).toBe("标题");
    expect(head.children[1]!.text).toBe("12:30");
    expect(card.children[1]!.children[0]!.className).toBe("nl-card__text");
    expect(card.children[1]!.children[0]!.text).toBe("正文");
  });

  it("item / panel / split：标签与类名符合约定", () => {
    const { container, engine } = setup();
    engine.install(doc() as never);

    const item = byId(container, id(3))!;
    expect(item.className).toContain("nl-item");
    expect(item.children[0]!.text).toBe("条目");
    expect(item.children[1]!.text).toBe("刚刚");

    expect(byId(container, id(4))!.tag).toBe("section");
    expect(byId(container, id(4))!.className).toContain("nl-panel");
    expect(byId(container, id(5))!.className).toContain("nl-split");
  });

  it("契约外字段会报 settings fault", () => {
    const { engine, faults } = setup();
    const d = doc();
    (d.root.layout[0]!.settings as Record<string, unknown>).nope = 1;
    engine.install(d as never);
    expect(faults.join("|")).toContain("不在契约里");
  });

  it("card：text 与 layout 子节点共存，patch 文本后子节点仍在且身份不变", () => {
    const { container, engine, faults } = setup();
    const d = doc();
    const original = d.root.layout[0]!;
    const kids = [
      { id: id(10), kind: "text", order: 10, settings: { text: "甲" } },
      { id: id(11), kind: "text", order: 20, settings: { text: "乙" } },
    ];
    engine.install({
      ...d,
      root: { ...d.root, layout: [{ ...original, layout: kids }, ...d.root.layout.slice(1)] },
    } as never);
    expect(faults).toEqual([]);

    const card = byId(container, id(2))!;
    const body = card.children[1]!;
    const textPart = body.children[0]!;
    expect(textPart.className).toBe("nl-card__text");
    expect(textPart.text).toBe("正文");
    const childEls = body.children.slice(1);
    expect(childEls.map((el) => el.attrs.get("data-nl-id"))).toEqual([id(10), id(11)]);

    engine.patch(id(2), { "settings.text": "新正文" });
    expect(faults).toEqual([]);
    expect(byId(container, id(2))).toBe(card);
    expect(body.children[0]).toBe(textPart);
    expect(textPart.text).toBe("新正文");
    expect(body.children.slice(1)).toEqual(childEls);

    engine.patch(id(2), { "settings.text": "" });
    expect(body.children).toEqual(childEls);
    expect(body.children.some((el) => el.className === "nl-card__text")).toBe(false);

    engine.patch(id(2), { "settings.text": "写回" });
    expect(body.children[0]).toBe(textPart);
    expect(body.children[0]!.className).toBe("nl-card__text");
    expect(body.children[0]!.text).toBe("写回");
    expect(body.children.slice(1)).toEqual(childEls);
  });

  it("card：没正文也没子节点时 body 保持为空，写回正文再挂文字", () => {
    const { container, engine, faults } = setup();
    const d = doc();
    const original = d.root.layout[0]!;
    engine.install({
      ...d,
      root: {
        ...d.root,
        layout: [{ ...original, settings: { title: "标题" } }, ...d.root.layout.slice(1)],
      },
    } as never);
    expect(faults).toEqual([]);
    const body = byId(container, id(2))!.children[1]!;
    expect(body.children).toEqual([]);

    engine.patch(id(2), { "settings.text": "有正文了" });
    expect(body.children.map((el) => el.className)).toEqual(["nl-card__text"]);
    expect(body.children[0]!.text).toBe("有正文了");

    engine.patch(id(2), { "settings.text": "" });
    expect(body.children).toEqual([]);
  });
});
