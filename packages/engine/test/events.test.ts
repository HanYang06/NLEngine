import { describe, expect, it } from "vitest";
import { Engine, EVENT_TYPES } from "../src/index.ts";
import type { TreeDocument } from "../src/types.ts";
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
