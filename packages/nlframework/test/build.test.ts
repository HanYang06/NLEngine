import { describe, expect, it } from "vitest";
import { defineKind, validateTreeDocument, type TreeDocument } from "../../engine/src/index.ts";
import { basicKinds } from "../../components-basic/src/index.ts";
import { Sdk, type SdkNode } from "../../sdk-ts/src/index.ts";
import { StaticTreeBuildError, buildStaticTree, serializeTreeDocument } from "../src/build.ts";

describe("buildStaticTree：静态 tree 构建入口", () => {
  it("同一个 builder 重复构建得到确定的 16 位 hex ID 与相同文档", () => {
    const define = (sdk: Sdk): SdkNode =>
      sdk.app({
        layout: [
          sdk.column({
            layout: [sdk.text({ text: "你好" }), sdk.button({ text: "保存", on: { click: "save" } })],
          }),
        ],
      });
    const first = buildStaticTree(define);
    const second = buildStaticTree(define);
    expect(first).toEqual(second);
    expect(serializeTreeDocument(first)).toBe(serializeTreeDocument(second));
    expect(first.root.id).toBe("0000000000000004");
    expect(first.root.layout![0]!.id).toBe("0000000000000003");
    expect(first.root.layout![0]!.layout!.map((n) => n.id)).toEqual(["0000000000000001", "0000000000000002"]);
    expect(first.root.order).toBe(10);
    expect(first.data).toEqual({});
    expect(validateTreeDocument(first)).toEqual([]);
  });

  it("可以按 runtime 的 kinds 校验基础组件，并保留 pages / active / data 选项", () => {
    const doc = buildStaticTree(
      (sdk) =>
        sdk.app({
          layout: [
            sdk.card({ title: "标题", text: "正文" }),
            sdk.table({ caption: "表", columns: [{ value: "a", label: "A" }], rows: [["1"]] }),
          ],
        }),
      {
        kinds: basicKinds,
        pages: [{ id: "0000000000000003", title: "首页", route: "/" }],
        active: "0000000000000003",
        data: { name: "Ada" },
      },
    );
    expect(doc.root.layout!.map((n) => n.kind)).toEqual(["card", "table"]);
    expect(doc.pages).toEqual([{ id: "0000000000000003", title: "首页", route: "/" }]);
    expect(doc.active).toBe("0000000000000003");
    expect(doc.data).toEqual({ name: "Ada" });
    expect(validateTreeDocument(doc, { kinds: basicKinds })).toEqual([]);
  });

  it("自定义 kind 由传入 kinds 决定是否识别，并按自定义 fields 校验 settings", () => {
    const badge = defineKind({ name: "badge", fields: { label: "string" } });
    const good = (sdk: Sdk) => sdk.app({ layout: [sdk.customNode("badge", { settings: { label: "新" } })] });
    expect(validateTreeDocument(buildStaticTree(good, { kinds: { badge } }), { kinds: { badge } })).toEqual(
      [],
    );
    expect(() => buildStaticTree(good)).toThrow(StaticTreeBuildError);
    expect(() => buildStaticTree(good)).toThrow(/未知 kind：badge/);
    const bad = (sdk: Sdk) =>
      sdk.app({ layout: [sdk.customNode("badge", { settings: { label: 42 as unknown as string } })] });
    try {
      buildStaticTree(bad, { kinds: { badge } });
      throw new Error("expected build to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(StaticTreeBuildError);
      expect((error as StaticTreeBuildError).issues.some((i) => i.code === "settings")).toBe(true);
    }
  });

  it("坏树在构建期失败：非法 setting、重复 id、非法 order 都收集为 issues", () => {
    expect(() => buildStaticTree((sdk) => sdk.app({ layout: [sdk.text({ text: 42 } as never)] }))).toThrow(
      StaticTreeBuildError,
    );
    expect(() =>
      buildStaticTree((sdk) => {
        const a = sdk.text({ text: "a" });
        const b = sdk.text({ text: "b" });
        b.id = a.id;
        return sdk.app({ layout: [a, b] });
      }),
    ).toThrow(/重复的节点 id/);
    expect(() => buildStaticTree((sdk) => sdk.app({ layout: [sdk.text({ text: "a", order: -1 })] }))).toThrow(
      /order 必须是非负整数/,
    );
  });

  it("serializeTreeDocument 对键序不同但内容相同的文档输出相同 JSON", () => {
    const a = {
      schema: "nlframework.tree/1",
      version: 1,
      root: { id: "0000000000000001", kind: "app", order: 0, settings: { a: 1, b: 2 } },
    } as TreeDocument;
    const b = {
      root: { settings: { b: 2, a: 1 }, order: 0, kind: "app", id: "0000000000000001" },
      version: 1,
      schema: "nlframework.tree/1",
    } as TreeDocument;
    expect(serializeTreeDocument(a)).toBe(serializeTreeDocument(b));
    expect(serializeTreeDocument(a)).toBe(
      '{"root":{"id":"0000000000000001","kind":"app","order":0,"settings":{"a":1,"b":2}},"schema":"nlframework.tree/1","version":1}',
    );
    expect(JSON.parse(serializeTreeDocument(a))).toEqual(a);
    expect(serializeTreeDocument(a, { pretty: true })).toContain('\n  "root"');
  });
});
