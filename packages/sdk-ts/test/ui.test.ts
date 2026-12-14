import { describe, expect, it } from "vitest";
import { Sdk, createUi, type Up } from "../src/index.ts";

const counter = () => {
  let n = 0;
  return () => (++n).toString(16).padStart(16, "0");
};

function setup() {
  const sdk = new Sdk({ newId: counter() });
  return { sdk, ui: createUi(sdk) };
}

function installData(messages: Up[]) {
  const first = messages[0];
  if (!first || first.t !== "install") throw new Error("expected install");
  return first.doc.data as Record<string, unknown>;
}

describe("Ui.data", () => {
  it("mount 前深合并，后一次覆盖同名字段但保留兄弟字段", () => {
    const { sdk, ui } = setup();
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m));
    ui.data({ a: { b: 1, c: 2 } });
    ui.data({ a: { b: 3 } });
    ui.mount();
    expect(installData(sent)).toEqual({ a: { b: 3, c: 2 } });
  });

  it("mount 后同步给引擎", () => {
    const { sdk, ui } = setup();
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m));
    ui.mount();
    ui.data({ a: { b: 1 } });
    const msg = sent.find((m) => m.t === "data");
    expect(msg?.t === "data" ? msg.patch : undefined).toEqual({ a: { b: 1 } });
  });

  it("null 删除字段，数组整体替换", () => {
    const { sdk, ui } = setup();
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m));
    ui.data({ a: { b: 1 }, list: [1, 2] });
    ui.data({ a: null, list: [3] });
    ui.mount();
    expect(installData(sent)).toEqual({ list: [3] });
  });

  it("挡住原型链字段", () => {
    const { sdk, ui } = setup();
    const sent: Up[] = [];
    sdk.connect((m) => sent.push(m));
    const patch = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":{"x":1},"prototype":{"y":1},"ok":1}',
    );
    ui.data(patch as Record<string, unknown>);
    ui.mount();
    const data = installData(sent);
    expect(data).toEqual({ ok: 1 });
    expect(Object.prototype.hasOwnProperty.call(data, "__proto__")).toBe(false);
    expect((Object.prototype as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("dispose 后不能再改数据", () => {
    const { ui } = setup();
    ui.dispose();
    expect(() => ui.data({ a: 1 })).toThrow(/dispose/);
  });
});

describe("Ui.make", () => {
  it("公开的通用工厂覆盖已知 kind（含 basic）", () => {
    const { ui } = setup();
    const image = ui.make("image", { src: "/a.png", alt: "a" });
    const select = ui.make("select", { options: [{ value: "a" }] });
    const card = ui.make("card", { title: "T" });
    expect(image.node.kind).toBe("image");
    expect(image.node.settings).toEqual({ src: "/a.png", alt: "a" });
    expect(select.node.kind).toBe("select");
    expect(card.node.kind).toBe("card");
    expect(() => ui.make("text", { text: "x", nope: 1 } as never)).toThrow(/没有 settings 字段/);
  });

  it("dispose 后 make 会抛错", () => {
    const { ui } = setup();
    ui.dispose();
    expect(() => ui.make("image", { src: "/a.png" })).toThrow(/dispose/);
  });
});
