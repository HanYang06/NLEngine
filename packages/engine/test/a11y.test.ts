import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.ts";
import type { Node, TreeDocument } from "../src/types.ts";
import { FakeHost, byId, type FakeEl } from "./fake-host.ts";
const id = (n: number) => n.toString(16).padStart(16, "0");
function setup(d: TreeDocument) {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: string[] = [];
  const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ":" + e.message) });
  engine.install(d);
  return { host, container, engine, faults };
}
function doc(layout: Node[]): TreeDocument {
  return { schema: "nlframework.tree/1", version: 1, root: { id: id(1), kind: "column", order: 0, layout } };
}
describe("无障碍关联闭环", () => {
  it("节点落稳定 DOM id，labelledBy/describedBy/tab.controls 指向真实存在元素", () => {
    const d = doc([
      { id: id(2), kind: "text", order: 10, settings: { text: "姓名" } },
      { id: id(3), kind: "input", order: 20, a11y: { labelledBy: id(2), describedBy: `${id(2)} ${id(4)}` } },
      { id: id(4), kind: "text", order: 30, settings: { text: "说明" } },
      { id: id(5), kind: "tab", order: 40, settings: { label: "页", controls: id(4) } },
    ]);
    const { container, faults } = setup(d);
    expect(faults).toEqual([]);
    expect(byId(container, id(2))!.attrs.get("id")).toBe(id(2));
    expect(byId(container, id(3))!.attrs.get("aria-labelledby")).toBe(id(2));
    expect(byId(container, id(3))!.attrs.get("aria-describedby")).toBe(`${id(2)} ${id(4)}`);
    expect(byId(container, id(5))!.attrs.get("aria-controls")).toBe(id(4));
  });
  it("不存在的引用在 install 被拒绝；patch 也不允许写成坏引用", () => {
    const bad = doc([{ id: id(2), kind: "input", order: 10, a11y: { labelledBy: id(99) } }]);
    const a = setup(bad);
    expect(a.faults.join("|")).toContain("引用的节点不存在");
    expect(a.engine.node(id(2))).toBeUndefined();
    const b = setup(doc([{ id: id(2), kind: "input", order: 10, a11y: { label: "ok" } }]));
    b.engine.patch(id(2), { "a11y.labelledBy": id(99) });
    expect(b.faults.join("|")).toContain("引用的节点不存在");
    expect(b.engine.node(id(2))!.a11y).toEqual({ label: "ok" });
    expect(byId(b.container, id(2))!.attrs.get("aria-labelledby")).toBeUndefined();
  });
});

describe("标题层级 aria-level（P9-04）", () => {
  it("role=heading + level 1–6 落到 aria-level", () => {
    for (const level of [1, 2, 3, 4, 5, 6] as const) {
      const { container, faults } = setup(
        doc([
          {
            id: id(2),
            kind: "text",
            order: 10,
            settings: { text: "标题" },
            a11y: { role: "heading", level },
          },
        ]),
      );
      expect(faults, String(level)).toEqual([]);
      const el = byId(container, id(2))!;
      expect(el.attrs.get("role")).toBe("heading");
      expect(el.attrs.get("aria-level")).toBe(String(level));
    }
  });

  it("level 只接受 1–6 的整数，非法值 fault 且整棵树不装载", () => {
    for (const bad of [0, 7, 1.5, -1, "2", true] as unknown[]) {
      const { container, faults } = setup(
        doc([
          {
            id: id(2),
            kind: "text",
            order: 10,
            settings: { text: "标题" },
            a11y: { role: "heading", level: bad as never },
          },
        ]),
      );
      expect(faults.join("|"), String(bad)).toContain("a11y.level");
      expect(byId(container, id(2)), String(bad)).toBeUndefined();
    }
  });

  it("patch 可更新与移除 level，非法 patch 不改旧值", () => {
    const { container, engine, faults } = setup(
      doc([
        {
          id: id(2),
          kind: "text",
          order: 10,
          settings: { text: "标题" },
          a11y: { role: "heading", level: 1 },
        },
      ]),
    );
    const el = byId(container, id(2))!;
    expect(el.attrs.get("aria-level")).toBe("1");

    engine.patch(id(2), { "a11y.level": 3 });
    expect(el.attrs.get("aria-level")).toBe("3");
    const before = faults.length;
    engine.patch(id(2), { "a11y.level": 9 });
    expect(faults.length).toBeGreaterThan(before);
    expect(faults.join("|")).toContain("a11y.level");
    expect(engine.node(id(2))!.a11y?.level).toBe(3);
    expect(el.attrs.get("aria-level")).toBe("3");

    engine.patch(id(2), {}, ["a11y.level"]);
    expect(el.attrs.get("aria-level")).toBeUndefined();
    expect(el.attrs.get("role")).toBe("heading");
  });
});

describe("A11y 展开/控制/当前/弹出（P9-05）", () => {
  it("expanded/controls/current/hasPopup 映射到对应 aria-*，可 patch 更新与移除", () => {
    const d = doc([
      { id: id(2), kind: "text", order: 10, settings: { text: "菜单" } },
      {
        id: id(3),
        kind: "button",
        order: 20,
        settings: { text: "打开" },
        a11y: {
          expanded: true,
          controls: `${id(2)} ${id(4)}`,
          current: "page",
          hasPopup: "menu",
        },
      },
      { id: id(4), kind: "text", order: 30, settings: { text: "内容" } },
    ]);
    const { container, engine, faults } = setup(d);
    expect(faults).toEqual([]);
    const el = byId(container, id(3))!;
    expect(el.attrs.get("aria-expanded")).toBe("true");
    expect(el.attrs.get("aria-controls")).toBe(`${id(2)} ${id(4)}`);
    expect(el.attrs.get("aria-current")).toBe("page");
    expect(el.attrs.get("aria-haspopup")).toBe("menu");

    engine.patch(id(3), {
      "a11y.expanded": false,
      "a11y.controls": id(4),
      "a11y.current": "step",
      "a11y.hasPopup": "dialog",
    });
    expect(el.attrs.get("aria-expanded")).toBe("false");
    expect(el.attrs.get("aria-controls")).toBe(id(4));
    expect(el.attrs.get("aria-current")).toBe("step");
    expect(el.attrs.get("aria-haspopup")).toBe("dialog");

    engine.patch(id(3), {}, ["a11y.controls", "a11y.current", "a11y.hasPopup"]);
    expect(el.attrs.get("aria-controls")).toBeUndefined();
    expect(el.attrs.get("aria-current")).toBeUndefined();
    expect(el.attrs.get("aria-haspopup")).toBeUndefined();
  });

  it('expanded:false 写 "false"，未写不落属性；patch 移除后属性消失', () => {
    const d = doc([
      { id: id(2), kind: "button", order: 10, settings: { text: "折叠" }, a11y: { expanded: false } },
      { id: id(3), kind: "button", order: 20, settings: { text: "未写" } },
    ]);
    const { container, engine, faults } = setup(d);
    expect(faults).toEqual([]);
    const folded = byId(container, id(2))!;
    expect(folded.attrs.get("aria-expanded")).toBe("false");
    expect(byId(container, id(3))!.attrs.get("aria-expanded")).toBeUndefined();
    engine.patch(id(2), { "a11y.expanded": true });
    expect(folded.attrs.get("aria-expanded")).toBe("true");
    engine.patch(id(2), { "a11y.expanded": false });
    expect(folded.attrs.get("aria-expanded")).toBe("false");
    engine.patch(id(2), {}, ["a11y.expanded"]);
    expect(folded.attrs.get("aria-expanded")).toBeUndefined();
  });

  it("非法 expanded/current/hasPopup/controls 值一律 fault 且不装载", () => {
    const cases: Array<Record<string, unknown>> = [
      { expanded: "yes" },
      { expanded: 0 },
      { current: "today" },
      { current: true },
      { hasPopup: "tooltip" },
      { hasPopup: 1 },
      { controls: "" },
      { controls: 123 },
    ];
    for (const a11y of cases) {
      const { container, faults } = setup(
        doc([{ id: id(2), kind: "button", order: 10, settings: { text: "x" }, a11y: a11y as never }]),
      );
      expect(faults.join("|"), JSON.stringify(a11y)).toContain("a11y.");
      expect(byId(container, id(2)), JSON.stringify(a11y)).toBeUndefined();
    }
  });

  it("controls 引用不存在的节点：install 与 patch 均被拒", () => {
    const bad = setup(
      doc([{ id: id(2), kind: "button", order: 10, settings: { text: "x" }, a11y: { controls: id(99) } }]),
    );
    expect(bad.faults.join("|")).toContain("a11y.controls 引用的节点不存在");
    expect(bad.engine.node(id(2))).toBeUndefined();

    const ok = setup(doc([{ id: id(2), kind: "button", order: 10, settings: { text: "x" } }]));
    ok.engine.patch(id(2), { "a11y.controls": `${id(99)} ${id(2)}` });
    expect(ok.faults.join("|")).toContain("a11y.controls 引用的节点不存在");
    expect(ok.engine.node(id(2))!.a11y).toBeUndefined();
    expect(byId(ok.container, id(2))!.attrs.get("aria-controls")).toBeUndefined();
  });
});

describe("A11y 校验状态（P9-06）", () => {
  it("invalid/required/errormessage 映射到 aria-invalid/required/errormessage，可 patch 更新与清除", () => {
    const d = doc([
      { id: id(2), kind: "text", order: 10, settings: { text: "请输入邮箱" } },
      {
        id: id(3),
        kind: "input",
        order: 20,
        a11y: { invalid: true, required: true, errormessage: id(2) },
      },
    ]);
    const { container, engine, faults } = setup(d);
    expect(faults).toEqual([]);
    const el = byId(container, id(3))!;
    expect(el.attrs.get("aria-invalid")).toBe("true");
    expect(el.attrs.get("aria-required")).toBe("true");
    expect(el.attrs.get("aria-errormessage")).toBe(id(2));

    engine.patch(id(3), {
      "a11y.invalid": false,
      "a11y.required": false,
      "a11y.errormessage": id(4),
    });
    // id(4) 不存在，整条 patch 被拒，旧值不变；先确认这一点再写合法引用。
    expect(faults.join("|")).toContain("a11y.errormessage 引用的节点不存在");
    expect(el.attrs.get("aria-invalid")).toBe("true");
    expect(el.attrs.get("aria-required")).toBe("true");
    expect(el.attrs.get("aria-errormessage")).toBe(id(2));

    engine.patch(id(3), { "a11y.invalid": false, "a11y.required": false });
    expect(el.attrs.get("aria-invalid")).toBe("false");
    expect(el.attrs.get("aria-required")).toBe("false");
    engine.patch(id(3), {}, ["a11y.invalid", "a11y.required", "a11y.errormessage"]);
    expect(el.attrs.get("aria-invalid")).toBeUndefined();
    expect(el.attrs.get("aria-required")).toBeUndefined();
    expect(el.attrs.get("aria-errormessage")).toBeUndefined();
  });

  it("非法 invalid/required/errormessage 值一律 fault 且不装载", () => {
    const cases: Array<Record<string, unknown>> = [
      { invalid: "yes" },
      { invalid: 0 },
      { required: "yes" },
      { required: 1 },
      { errormessage: "" },
      { errormessage: 123 },
    ];
    for (const a11y of cases) {
      const { container, faults } = setup(
        doc([{ id: id(2), kind: "input", order: 10, a11y: a11y as never }]),
      );
      expect(faults.join("|"), JSON.stringify(a11y)).toContain("a11y.");
      expect(byId(container, id(2)), JSON.stringify(a11y)).toBeUndefined();
    }
  });

  it("errormessage 引用不存在的节点：install 与 patch 均被拒", () => {
    const bad = setup(doc([{ id: id(2), kind: "input", order: 10, a11y: { errormessage: id(99) } }]));
    expect(bad.faults.join("|")).toContain("a11y.errormessage 引用的节点不存在");
    expect(bad.engine.node(id(2))).toBeUndefined();

    const ok = setup(doc([{ id: id(2), kind: "input", order: 10, settings: { name: "x" } }]));
    ok.engine.patch(id(2), { "a11y.errormessage": id(99) });
    expect(ok.faults.join("|")).toContain("a11y.errormessage 引用的节点不存在");
    expect(byId(ok.container, id(2))!.attrs.get("aria-errormessage")).toBeUndefined();
    expect(ok.engine.node(id(2))!.a11y).toBeUndefined();
  });
});

describe("a11y.tabIndex", () => {
  it("整数 tabIndex 落到 tabindex，patch 可改可移除", () => {
    const { container, engine, faults } = setup(
      doc([{ id: id(2), kind: "column", order: 10, a11y: { role: "main", tabIndex: 0 } }]),
    );
    expect(faults).toEqual([]);
    const el = byId(container, id(2))!;
    expect(el.attrs.get("role")).toBe("main");
    expect(el.attrs.get("tabindex")).toBe("0");
    engine.patch(id(2), { "a11y.tabIndex": -1 });
    expect(el.attrs.get("tabindex")).toBe("-1");
    engine.patch(id(2), {}, ["a11y.tabIndex"]);
    expect(el.attrs.get("tabindex")).toBeUndefined();
  });

  it("非整数 tabIndex 报 fault，整条 patch 不改旧值", () => {
    const { container, engine, faults } = setup(
      doc([{ id: id(2), kind: "column", order: 10, a11y: { tabIndex: 0 } }]),
    );
    const before = faults.length;
    engine.patch(id(2), { "a11y.tabIndex": 1.5 });
    expect(faults.length).toBeGreaterThan(before);
    expect(faults.join("|")).toContain("a11y.tabIndex");
    expect(engine.node(id(2))!.a11y?.tabIndex).toBe(0);
    expect(byId(container, id(2))!.attrs.get("tabindex")).toBe("0");
  });
});
