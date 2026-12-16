import { describe, expect, it } from "vitest";
import { defineKind, validateTreeDocument } from "../src/index.ts";
import type { Node, TreeDocument } from "../src/types.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");

function doc(extra: Partial<TreeDocument> = {}): TreeDocument {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "app",
      order: 0,
      layout: [{ id: id(2), kind: "text", order: 10, settings: { text: "ok" } }],
    },
    ...extra,
  };
}

describe("validateTreeDocument：构建期复用 Engine 规则", () => {
  it("合法文档返回空问题列表且不修改输入", () => {
    const input = doc();
    const before = JSON.stringify(input);
    expect(validateTreeDocument(input)).toEqual([]);
    expect(JSON.stringify(input)).toBe(before);
  });

  it("未知 kind 默认报 kind；传入自定义 kinds 后按该 kind 的 fields 校验 settings", () => {
    const badge = defineKind({ name: "badge", fields: { label: "string" } });
    const input: TreeDocument = {
      ...doc(),
      root: {
        ...doc().root,
        layout: [{ id: id(2), kind: "badge", order: 10, settings: { label: "新" } } as Node],
      },
    };
    expect(
      validateTreeDocument(input).some((i) => i.code === "kind" && i.message.includes("未知 kind")),
    ).toBe(true);
    expect(validateTreeDocument(input, { kinds: { badge } })).toEqual([]);
    (input.root.layout![0]!.settings as Record<string, unknown>).label = 42;
    expect(validateTreeDocument(input, { kinds: { badge } }).some((i) => i.code === "settings")).toBe(true);
  });

  it("拒绝重复 id、非法 order / settings / slot 与危险 bind 路径", () => {
    const input = doc();
    input.root.layout = [
      { id: id(2), kind: "text", order: 10, settings: { text: 42 } },
      {
        id: id(2),
        kind: "text",
        order: -1,
        settings: { text: "重复" },
        slot: { nope: 1 },
        bind: { text: "__proto__.x" },
      } as Node,
    ];
    const messages = validateTreeDocument(input)
      .map((i) => i.message)
      .join("\n");
    expect(messages).toContain("重复的节点 id");
    expect(messages).toContain("order 必须是非负整数");
    expect(messages).toContain("settings 类型不对");
    expect(messages).toContain("slot 字段不在契约里");
    expect(messages).toContain("bind 路径不安全");
  });

  it("检查页面声明、a11y IDREF 与集合数据形状（有 data 时）", () => {
    const badPages = doc({ pages: [{ id: id(99), title: "不存在", route: "/x" }], active: id(99) });
    expect(
      validateTreeDocument(badPages).some((i) => i.code === "page" && i.message.includes("页面不在树里")),
    ).toBe(true);
    const badRef = doc();
    badRef.root.layout![0]!.a11y = { labelledBy: id(98) };
    expect(
      validateTreeDocument(badRef).some((i) => i.code === "tree" && i.message.includes("引用的节点不存在")),
    ).toBe(true);
    const badCollection: TreeDocument = {
      ...doc(),
      root: {
        id: id(1),
        kind: "app",
        order: 0,
        layout: [
          {
            id: id(2),
            kind: "column",
            order: 10,
            collection: {
              source: "items",
              key: "id",
              templates: { item: { id: id(3), kind: "text", order: 10 } },
            },
          },
        ],
      },
      data: { items: [{ id: 1 }, { id: 1 }] },
    };
    const issues = validateTreeDocument(badCollection)
      .map((i) => i.message)
      .join("\n");
    expect(issues).toContain("集合 key 重复");
    expect(validateTreeDocument({ ...badCollection, data: {} })).toEqual([]);
  });
});
