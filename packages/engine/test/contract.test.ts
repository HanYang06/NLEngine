import { describe, expect, it } from "vitest";
import { basicKinds } from "../../components-basic/src/index.ts";
import {
  BASIC_KIND_FIELDS,
  type SettingType as BasicSettingType,
} from "../../components-basic/src/generated/kinds.ts";
import { Engine } from "../src/engine.ts";
import { KIND_FIELDS, type SettingType } from "../src/generated/kinds.ts";
import type { Node, TreeDocument } from "../src/types.ts";
import { FakeHost, byId, textContent, type FakeEl } from "./fake-host.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");
function doc(layout: Node[] = [], data: Record<string, unknown> = {}): TreeDocument {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    data,
    root: { id: id(1), kind: "column", order: 0, layout },
  };
}
function setup(d: TreeDocument) {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: string[] = [];
  const engine = new Engine({
    host,
    container,
    kinds: basicKinds,
    onFault: (e) => faults.push(e.name + ":" + e.message),
  });
  engine.install(d);
  return { host, container, engine, faults };
}
function snapshot(el: FakeEl): unknown {
  return {
    tag: el.tag,
    attrs: [...el.attrs.entries()].sort(),
    vars: [...el.vars.entries()].sort(),
    styles: [...el.styles.entries()].sort(),
    props: [...el.props.entries()].sort(),
    className: el.className,
    text: el.text,
    children: el.children.map(snapshot),
  };
}
function sampleValue(type: SettingType | BasicSettingType): unknown {
  if (type === "boolean") return true;
  if (type === "integer") return 4;
  if (type === "options") return [{ value: "v", label: "V" }];
  if (type === "rows") return [["x"]];
  return "x";
}

describe("统一写入校验", () => {
  it("patch 写错 settings 类型被拒绝，节点与 DOM 不变", () => {
    const { engine, container, faults } = setup(
      doc([{ id: id(2), kind: "text", order: 10, settings: { text: "old" } }]),
    );
    const el = byId(container, id(2))!;
    const before = snapshot(el);
    engine.patch(id(2), { "settings.text": 42 });
    expect(faults.some((f) => f.startsWith("settings:"))).toBe(true);
    expect(engine.node(id(2))!.settings?.text).toBe("old");
    expect(snapshot(el)).toEqual(before);
  });

  it("image.width / height 只接受整数，错误类型整条拒绝且不改 DOM", () => {
    const { engine, container, faults } = setup(
      doc([{ id: id(2), kind: "image", order: 10, settings: { src: "/a.png", width: 100, height: 50 } }]),
    );
    const el = byId(container, id(2))!;
    const before = snapshot(el);
    engine.patch(id(2), { "settings.width": "100" });
    engine.patch(id(2), { "settings.height": 12.5 });
    expect(faults.filter((f) => f.startsWith("settings:")).length).toBeGreaterThanOrEqual(2);
    expect(engine.node(id(2))!.settings).toEqual({ src: "/a.png", width: 100, height: 50 });
    expect(snapshot(el)).toEqual(before);
  });

  it("patch 不能修改 id / kind / layout / bind / collection / order", () => {
    const { engine, container, faults } = setup(
      doc([{ id: id(2), kind: "text", order: 10, settings: { text: "old" } }]),
    );
    const el = byId(container, id(2))!;
    const before = snapshot(el);
    for (const [key, value] of [
      ["id", id(99)],
      ["kind", "button"],
      ["layout", []],
      ["bind", { text: "v" }],
      ["collection", { source: "x", key: "id", templates: {} }],
      ["order", 99],
    ] as const) {
      engine.patch(id(2), { [key]: value });
    }
    expect(faults.filter((f) => f.startsWith("tree:")).length).toBeGreaterThanOrEqual(6);
    expect(engine.node(id(2))!.id).toBe(id(2));
    expect(engine.node(id(2))!.kind).toBe("text");
    expect(engine.store.get(id(99))).toBeUndefined();
    expect(el.tag).toBe("span");
    expect(snapshot(el)).toEqual(before);
  });

  it("patch 仍可写 settings / slot / a11y / class / title / on", () => {
    const { engine, container, faults } = setup(
      doc([{ id: id(2), kind: "text", order: 10, settings: { text: "old" } }]),
    );
    const el = byId(container, id(2))!;
    engine.patch(id(2), {
      "settings.text": "new",
      "slot.grow": 2,
      "a11y.label": "说明",
      class: "x",
      title: "T",
      "on.click": "action.go",
    });
    expect(faults).toEqual([]);
    expect(textContent(el)).toBe("new");
    expect(el.vars.get("--nl-grow")).toBe("2");
    expect(el.attrs.get("aria-label")).toBe("说明");
    expect(el.className).toContain("x");
    expect(el.attrs.get("data-nl-title")).toBe("T");
    expect(engine.node(id(2))!.on?.click).toBe("action.go");
  });

  it("非法 slot / a11y / on / collection 结构会报契约 fault", () => {
    const cases: Array<[string, Record<string, unknown>]> = [
      ["slot", { grow: -1 }],
      ["slot", { nope: 1 }],
      ["a11y", { live: "loud" }],
      ["on", { click: { action: "", nope: true } }],
      ["collection", { source: "", key: "id", templates: {} }],
    ];
    for (const [key, value] of cases) {
      const node = { id: id(2), kind: "text", order: 10, settings: { text: "x" }, [key]: value } as Node;
      const { engine, faults } = setup(doc([node]));
      expect(faults.length).toBeGreaterThan(0);
      // 契约校验不通过：整条 install 被拒绝，不能留下半棵树。
      expect(engine.node(id(2))).toBeUndefined();
    }
  });

  it("静态 bind 字段与数据值都受 settings 契约约束", () => {
    const d = doc(
      [{ id: id(2), kind: "text", order: 10, settings: { text: "old" }, bind: { nope: "v" } as never }],
      { v: "ok" },
    );
    const { engine, container, faults } = setup(d);
    expect(faults.some((f) => f.startsWith("settings:"))).toBe(true);
    expect(engine.node(id(2))).toBeUndefined();
    expect(byId(container, id(2))).toBeUndefined();

    const d2 = doc([{ id: id(2), kind: "text", order: 10, settings: { text: "old" }, bind: { text: "v" } }], {
      v: "ok",
    });
    const t = setup(d2);
    expect(textContent(byId(t.container, id(2))!)).toBe("ok");
    t.engine.applyData({ v: 123 });
    expect(t.faults.some((f) => f.startsWith("settings:"))).toBe(true);
    expect(t.engine.node(id(2))!.settings?.text).toBe("ok");
    expect(textContent(byId(t.container, id(2))!)).toBe("ok");
  });

  it("options 的重复 value 被契约校验拒绝", () => {
    const { engine, faults } = setup(
      doc([
        { id: id(2), kind: "select", order: 10, settings: { options: [{ value: "a" }, { value: "a" }] } },
      ]),
    );
    expect(faults.some((f) => f.startsWith("settings:"))).toBe(true);
    expect(engine.node(id(2))).toBeUndefined();
  });

  it("rows 类型必须是字符串二维数组", () => {
    const bad = setup(
      doc([{ id: id(2), kind: "table", order: 10, settings: { rows: [["a"], "b"] } as never }]),
    );
    expect(bad.faults.some((f) => f.startsWith("settings:"))).toBe(true);
    expect(bad.engine.node(id(2))).toBeUndefined();
    const good = setup(doc([{ id: id(2), kind: "table", order: 10, settings: { rows: [["a", "b"]] } }]));
    expect(good.faults).toEqual([]);
    expect(good.engine.node(id(2))!.settings).toEqual({ rows: [["a", "b"]] });
  });

  it("未知 kind 仍保留 unknown 兜底渲染并记 kind fault", () => {
    const { container, faults } = setup(doc([{ id: id(2), kind: "future_kind", order: 10 } as never]));
    expect(faults.some((f) => f.startsWith("kind:"))).toBe(true);
    const el = byId(container, id(2))!;
    expect(el.className).toContain("nl-unknown");
  });
});

describe("声明字段必须有效果", () => {
  it("从 kinds 契约删除无行为的 app.name / app.version", () => {
    expect(KIND_FIELDS.app).toEqual({});
  });

  it("每个核心/基础 kind 的每个声明字段改值后都改变渲染结果", () => {
    const all: Record<string, Record<string, SettingType | BasicSettingType>> = {
      ...KIND_FIELDS,
      ...BASIC_KIND_FIELDS,
    };
    const missing: string[] = [];
    for (const [kind, fields] of Object.entries(all)) {
      for (const [field, type] of Object.entries(fields)) {
        // radio.value 只有在有选项时才有行为；给这类字段一个能匹配的选项。
        const extra = kind === "radio" && field === "value" ? { options: [{ value: "x" }] } : {};
        const nodeBase = { id: id(2), kind, order: 10, settings: { ...extra } } as Node;
        const a = setup(doc([nodeBase]));
        const sample = kind === "tab" && field === "controls" ? id(1) : sampleValue(type);
        const b = setup(doc([{ ...nodeBase, settings: { ...extra, [field]: sample } } as Node]));
        const ea = byId(a.container, id(2));
        const eb = byId(b.container, id(2));
        if (!ea || !eb || JSON.stringify(snapshot(ea)) === JSON.stringify(snapshot(eb))) {
          missing.push(kind + "." + field);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});
