import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.ts";
import type { TreeDocument } from "../src/types.ts";
import { FakeHost, byId, count, textContent, type FakeEl } from "./fake-host.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");

function doc(): TreeDocument {
  return {
    schema: "dendro.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "app",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "column",
          order: 10,
          layout: [
            {
              id: id(3),
              kind: "text",
              order: 10,
              settings: { text: "占位" },
              bind: { text: "status.label" },
            },
            { id: id(4), kind: "button", order: 20, settings: { text: "点我" }, on: { click: "action.go" } },
            { id: id(5), kind: "input", order: 30, settings: { value: "默认值", placeholder: "名字" } },
            { id: id(6), kind: "checkbox", order: 40, settings: { label: "记住", checked: true } },
            { id: id(8), kind: "image", order: 50, settings: { src: "/a.png", alt: "图" } },
            { id: id(9), kind: "link", order: 60, settings: { text: "链接", href: "https://example.com" } },
            { id: id(10), kind: "spinner", order: 70, settings: { label: "等待" } },
          ],
        },
      ],
    },
    data: { status: { label: "初始" } },
  };
}

function setup(d: TreeDocument = doc()) {
  const host = new FakeHost();
  const container = host.create("div") as FakeEl;
  const first = new Engine({ host, container });
  first.install(d);
  const beforeCreated = host.created;
  const faults: Error[] = [];
  const events: string[] = [];
  const engine = new Engine({
    host,
    container,
    onFault: (error) => faults.push(error),
    onEvent: (event) => events.push(event.action),
  });
  return { host, container, first, beforeCreated, faults, events, engine };
}

describe("hydration：接管服务端 DOM", () => {
  it("成功认领既有元素，不 clear、不 create，保留活状态并绑定事件", () => {
    const d = doc();
    const { host, container, beforeCreated, faults, events, engine } = setup(d);
    const root = byId(container, id(1))!;
    const text = byId(container, id(3))!;
    const button = byId(container, id(4))!;
    const input = byId(container, id(5))!;
    const checkbox = byId(container, id(6))!;
    const box = host.query(checkbox, "input") as FakeEl;
    const spinner = byId(container, id(10))!;
    const label = host.query(text, ".nl-text__label")!;
    const buttonLabel = host.query(button, ".nl-button__label")!;
    host.setProp(input, "value", "用户已经输入");
    host.focus(input);
    host.setProp(box, "checked", false);

    expect(engine.hydrate(d)).toBe(true);
    expect(faults).toEqual([]);
    expect(host.created).toBe(beforeCreated);
    expect(byId(container, id(1))).toBe(root);
    expect(byId(container, id(3))).toBe(text);
    expect(host.query(text, ".nl-text__label")).toBe(label);
    expect(byId(container, id(4))).toBe(button);
    expect(host.query(button, ".nl-button__label")).toBe(buttonLabel);
    expect(byId(container, id(5))).toBe(input);
    expect(host.readValue(input)).toBe("用户已经输入");
    expect(host.focused).toBe(input);
    expect(byId(container, id(6))).toBe(checkbox);
    expect(box.props.get("checked")).toBe(false);
    expect(byId(container, id(10))).toBe(spinner);
    expect(engine.stats).toEqual({ created: 0, patched: 0, removed: 0 });

    expect(engine.dispatch(id(4), "click")).toBe(false);
    expect(events).toEqual(["action.go"]);
    engine.receive({ t: "data", patch: { status: { label: "已更新" } } });
    expect(textContent(text)).toContain("已更新");
    expect(byId(container, id(3))).toBe(text);
  });

  it("接管后的文本与节点数和同一 doc 的普通 install 一致", () => {
    const d = doc();
    const { container, engine } = setup(d);
    expect(engine.hydrate(d)).toBe(true);

    const host = new FakeHost();
    const plainContainer = host.create("div") as FakeEl;
    new Engine({ host, container: plainContainer }).install(d);
    expect(textContent(container)).toBe(textContent(plainContainer));
    expect(count(container)).toBe(count(plainContainer));
  });

  it("缺内部 part 时不接管一半：hydration fault + 完整 install 回退", () => {
    const d = doc();
    const { host, container, faults, engine } = setup(d);
    const oldText = byId(container, id(3))!;
    host.remove(oldText, host.query(oldText, ".nl-text__label")!);
    const beforeCreated = host.created;

    expect(engine.hydrate(d)).toBe(false);
    expect(
      faults.some((error) => error.name === "hydration" && error.message.includes("回退为完整 install")),
    ).toBe(true);
    expect(host.created).toBeGreaterThan(beforeCreated);
    expect(byId(container, id(3))).not.toBe(oldText);
    expect(textContent(byId(container, id(3))!)).toContain("初始");
    expect(byId(container, id(5))).toBeDefined();
  });

  it("不支持的 kind（select）明确 fault 并回退普通 install", () => {
    const d: TreeDocument = {
      schema: "dendro.tree/1",
      version: 1,
      root: {
        id: id(1),
        kind: "app",
        order: 0,
        layout: [
          {
            id: id(2),
            kind: "select",
            order: 10,
            settings: { options: [{ value: "a", label: "A" }], value: "a" },
          },
        ],
      },
    };
    const { host, container, faults, engine } = setup(d);
    const beforeCreated = host.created;
    expect(engine.hydrate(d)).toBe(false);
    expect(faults.some((error) => error.name === "hydration")).toBe(true);
    expect(host.created).toBeGreaterThan(beforeCreated);
    expect(engine.stats.created).toBeGreaterThan(0);
    expect(host.query(container, "select")).not.toBeNull();
  });

  it("子元素顺序不一致时 fault 并回退", () => {
    const d = doc();
    const { host, container, faults, engine } = setup(d);
    const column = byId(container, id(2))!;
    const button = byId(container, id(4))!;
    host.insert(column, button, host.first(column));
    expect(engine.hydrate(d)).toBe(false);
    expect(faults.some((error) => error.name === "hydration")).toBe(true);
    expect(textContent(byId(container, id(3))!)).toContain("初始");
  });
});
