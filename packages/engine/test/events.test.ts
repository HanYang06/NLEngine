import { describe, expect, it } from "vitest";
import { Engine, EVENT_TYPES } from "../src/index.ts";
import type { Node, TreeDocument } from "../src/types.ts";
import { FakeHost, type FakeEl } from "./fake-host.ts";
const id = (n: number) => n.toString(16).padStart(16, "0");
function setup(extra: Record<string, unknown> = {}) {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const faults: string[] = [];
  const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ":" + e.message) });
  const doc: TreeDocument = {
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "column",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "button",
          order: 10,
          settings: { text: "Go" },
          on: { keydown: "action.go" },
          ...extra,
        },
      ],
    },
  };
  engine.install(doc);
  return { engine, container, faults };
}
describe("事件契约 v2", () => {
  it("共享事件表包含补上的日常事件", () => {
    for (const name of [
      "keyup",
      "contextmenu",
      "pointermove",
      "pointercancel",
      "pointerenter",
      "pointerleave",
      "compositionstart",
      "compositionupdate",
      "compositionend",
      "scroll",
      "load",
      "error",
      "animationend",
      "transitionend",
      "reset",
    ]) {
      expect(EVENT_TYPES).toContain(name);
    }
  });
  it("on 里的未知事件名在安装或 patch 时 fault，不能静默失效", () => {
    const a = setup({ on: { hover: "action.x" } });
    expect(a.faults.some((f) => f.startsWith("event:"))).toBe(true);
    expect(a.engine.node(id(2))).toBeUndefined();
    const b = setup();
    b.engine.patch(id(2), { "on.hover": "action.x" });
    expect(b.faults.some((f) => f.startsWith("event:"))).toBe(true);
    expect(b.engine.node(id(2))!.on).toEqual({ keydown: "action.go" });
  });
  it("dispatch 收到结构化 payload，并同时进 onEvent 与出站消息", () => {
    const { engine } = setup();
    const inline: unknown[] = [];
    const sent: unknown[] = [];
    engine.onOutbound((m) => {
      if (m.t === "event") sent.push(m);
    });
    (engine as unknown as { opts: { onEvent?: (e: unknown) => void } }).opts.onEvent = (e) => inline.push(e);
    const payload = { key: "Enter", code: "Enter", ctrlKey: true, repeat: false };
    expect(engine.dispatch(id(2), "keydown", "Enter", payload)).toBe(false);
    expect(inline[0]).toMatchObject({
      nodeId: id(2),
      targetId: id(2),
      type: "keydown",
      action: "action.go",
      value: "Enter",
      payload,
    });
    expect(sent[0]).toMatchObject({ t: "event", payload });
  });
});

describe("事件冒泡与 stop", () => {
  it("子与父都收到，stop 截断，prevent 继续累计", () => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const faults: string[] = [];
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name) });
    const doc: TreeDocument = {
      schema: "nlframework.tree/1",
      version: 1,
      root: {
        id: id(1),
        kind: "column",
        order: 0,
        on: { click: "root" },
        layout: [
          {
            id: id(2),
            kind: "button",
            order: 10,
            settings: { text: "Go" },
            on: { click: { action: "child", prevent: true } },
            layout: [
              {
                id: id(3),
                kind: "text",
                order: 10,
                settings: { text: "deep" },
                on: { click: { action: "deep", stop: true } },
              },
            ],
          },
        ],
      },
    };
    engine.install(doc);
    const seen: string[] = [];
    engine.onOutbound((m) => {
      if (m.t === "event") seen.push(m.nodeId + ":" + m.action);
    });
    expect(engine.dispatch(id(3), "click")).toBe(false);
    // deep 先收到并 stop，父级不再继续；child 的 prevent 没机会执行
    expect(seen).toEqual([id(3) + ":deep"]);
    seen.length = 0;
    engine.patch(id(3), { "on.click": "deep2" });
    expect(engine.dispatch(id(3), "click")).toBe(true);
    expect(seen).toEqual([id(3) + ":deep2", id(2) + ":child", id(1) + ":root"]);
    expect(faults).toEqual([]);
  });
});

describe("enter/leave 不沿祖先冒泡", () => {
  function nested() {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const faults: string[] = [];
    const engine = new Engine({ host, container, onFault: (e) => faults.push(e.name + ":" + e.message) });
    const doc: TreeDocument = {
      schema: "nlframework.tree/1",
      version: 1,
      root: {
        id: id(1),
        kind: "column",
        order: 0,
        on: {
          mouseenter: "panel.enter",
          mouseleave: "panel.leave",
          pointerenter: "panel.pe",
          pointerleave: "panel.pl",
          pointerdown: "panel.pd",
          click: "panel.click",
        },
        layout: [
          {
            id: id(2),
            kind: "column",
            order: 10,
            on: {
              mouseenter: "group.enter",
              mouseleave: "group.leave",
              pointerenter: "group.pe",
              pointerleave: "group.pl",
              pointerdown: "group.pd",
            },
            layout: [
              {
                id: id(3),
                kind: "link",
                order: 10,
                settings: { text: "链接", href: "#" },
                on: {
                  mouseenter: { action: "link.enter", prevent: true },
                  mouseleave: "link.leave",
                  pointerenter: "link.pe",
                  pointerleave: "link.pl",
                  pointerdown: "link.pd",
                  click: { action: "link.click", prevent: true },
                },
              },
              { id: id(4), kind: "text", order: 20, settings: { text: "无 handler" } },
            ],
          },
        ],
      },
    };
    engine.install(doc);
    const seen: string[] = [];
    engine.onOutbound((m) => {
      if (m.t === "event") seen.push(m.nodeId + ":" + m.type + ":" + m.action);
    });
    return { engine, seen, faults };
  }

  it("mouseenter / mouseleave 只调用目标节点自己的 handler", () => {
    const { engine, seen, faults } = nested();
    expect(engine.dispatch(id(3), "mouseleave")).toBe(false);
    expect(seen).toEqual([id(3) + ":mouseleave:link.leave"]);
    seen.length = 0;
    expect(engine.dispatch(id(3), "mouseenter")).toBe(true);
    expect(seen).toEqual([id(3) + ":mouseenter:link.enter"]);
    seen.length = 0;
    expect(engine.dispatch(id(2), "mouseleave")).toBe(false);
    expect(seen).toEqual([id(2) + ":mouseleave:group.leave"]);
    seen.length = 0;
    expect(engine.dispatch(id(2), "mouseenter")).toBe(false);
    expect(seen).toEqual([id(2) + ":mouseenter:group.enter"]);
    seen.length = 0;
    expect(engine.dispatch(id(1), "mouseleave")).toBe(false);
    expect(seen).toEqual([id(1) + ":mouseleave:panel.leave"]);
    seen.length = 0;
    expect(engine.dispatch(id(1), "mouseenter")).toBe(false);
    expect(seen).toEqual([id(1) + ":mouseenter:panel.enter"]);
    expect(faults).toEqual([]);
  });

  it("目标节点没有 enter/leave handler 时不会改交给祖先", () => {
    const { engine, seen } = nested();
    expect(engine.dispatch(id(4), "mouseleave")).toBe(false);
    expect(engine.dispatch(id(4), "mouseenter")).toBe(false);
    expect(seen).toEqual([]);
  });

  it("click 仍沿祖先冒泡，stop 仍截断", () => {
    const { engine, seen } = nested();
    expect(engine.dispatch(id(3), "click")).toBe(true);
    expect(seen).toEqual([id(3) + ":click:link.click", id(1) + ":click:panel.click"]);
    seen.length = 0;
    engine.patch(id(3), { "on.click": { action: "link.stop", stop: true } });
    expect(engine.dispatch(id(3), "click")).toBe(false);
    expect(seen).toEqual([id(3) + ":click:link.stop"]);
  });

  it("pointerenter / pointerleave 只调用目标节点自己的 handler", () => {
    const { engine, seen, faults } = nested();
    expect(engine.dispatch(id(3), "pointerenter")).toBe(false);
    expect(seen).toEqual([id(3) + ":pointerenter:link.pe"]);
    seen.length = 0;
    expect(engine.dispatch(id(3), "pointerleave")).toBe(false);
    expect(seen).toEqual([id(3) + ":pointerleave:link.pl"]);
    seen.length = 0;
    // pointerdown 不是 enter/leave，仍要冒泡
    expect(engine.dispatch(id(3), "pointerdown")).toBe(false);
    expect(seen).toEqual([
      id(3) + ":pointerdown:link.pd",
      id(2) + ":pointerdown:group.pd",
      id(1) + ":pointerdown:panel.pd",
    ]);
    expect(faults).toEqual([]);
  });
});

describe("事件名类型收窄", () => {
  it("Node.on 接受 EventType 中的事件名，拒绝未知事件名", () => {
    const valid: Node = {
      id: id(9),
      kind: "text",
      on: { click: "a.click", pointerenter: { action: "a.peek", stop: true }, focusout: "a.blur" },
    };
    expect(valid.on?.pointerenter).toEqual({ action: "a.peek", stop: true });

    const invalid: Node = {
      id: id(10),
      kind: "text",
      on: {
        // @ts-expect-error 未知事件名 hover 不在 EventType 中
        hover: "a.hover",
      },
    };
    expect(invalid.on).toEqual({ hover: "a.hover" });
  });
});
