import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  CardDef,
  PageDef,
  Sdk,
  createUi,
  defineComponent,
  layoutComponents,
  layoutPackage,
  type Ui,
} from "../src/index.ts";

const counter = () => {
  let n = 0;
  return () => (++n).toString(16).padStart(16, "0");
};

function setup() {
  const sdk = new Sdk({ newId: counter() });
  const ui = createUi(sdk);
  return { sdk, ui };
}

describe("布局组件", () => {
  it("Page 暴露 header / main / aside / footer 子句柄", () => {
    const { ui } = setup();
    const Page = ui.defineComponent(PageDef);
    const page = Page();
    const title = ui.text({ text: "首页" });
    const body = ui.text({ text: "正文" });
    page.header.add(title);
    page.main.add(body);

    expect(page.header.children).toEqual([title]);
    expect(page.main.children).toEqual([body]);
    expect(page.toNode().class).toBe("nl-page");
    expect(page.main.node.title).toBe("nl/page.main");
    expect(ui.registry.get("nl/page")?.slots).toEqual(["header", "main", "aside", "footer"]);
  });

  it("同一个组件可以实例化多次，registry 只登记一次", () => {
    const { ui } = setup();
    const Card = ui.defineComponent(CardDef);
    const a = Card();
    const b = Card();
    expect(a.id).not.toBe(b.id);
    expect(ui.registry.list().filter((e) => e.name === "nl/card")).toHaveLength(1);
  });

  it("installPackage 绑定整包并返回工厂", () => {
    const { ui } = setup();
    const factories = ui.installPackage(layoutPackage);
    expect(Object.keys(factories).sort()).toEqual(
      Object.keys(layoutComponents)
        .map((k) => layoutComponents[k as keyof typeof layoutComponents].name)
        .sort(),
    );
    expect(ui.registry.list()).toHaveLength(6);

    expect(factories["nl/card"]?.name).toBe("nl/card");
    expect(ui.registry.get("nl/card")?.slots).toEqual(["header", "body", "actions"]);
  });

  it("声明的 slot 没有返回时调用会报错", () => {
    const { ui } = setup();
    const Bad = defineComponent({
      name: "acme/bad",
      slots: ["body"],
      create(ui2: Ui) {
        return ui2.column({ class: "bad" });
      },
    });
    const BadFactory = ui.defineComponent(Bad);
    expect(() => BadFactory()).toThrow(/缺少 slot/);
  });

  it("同一个定义重复注册是幂等的，不同定义重名才报错", () => {
    const { ui } = setup();
    const first = ui.defineComponent(CardDef);
    // 多个页面共用同一个组件定义时，重复登记不能崩
    expect(ui.defineComponent(CardDef)).toBe(first);

    const Other = defineComponent({
      name: CardDef.name,
      create(ui2: Ui) {
        return ui2.column({ class: "other" });
      },
    });
    expect(() => ui.defineComponent(Other)).toThrow(/重复/);
  });

  it("布局卡片的类名与基础组件的业务卡片不冲突", () => {
    const { ui } = setup();
    const Card = ui.defineComponent(CardDef);
    const card = Card();
    expect(card.toNode().class).toBe("nl-layout-card");
    expect(card.header.toNode().class).toBe("nl-layout-card__head");
  });

  it("布局 CSS 走主题 token，且不再定义 .nl-card", () => {
    const css = readFileSync("packages/sdk-ts/styles/layout.css", "utf8");
    expect(css).not.toMatch(/\.nl-card\b/);
    expect(css).toMatch(/--nl-gap/);

    const tokens = JSON.parse(readFileSync("packages/theme/styles/tokens.json", "utf8")) as {
      tokens: Record<string, unknown>;
    };
    expect(tokens.tokens["--nl-gap"]).toBeDefined();
    expect(tokens.tokens["--nl-gap-lg"]).toBeDefined();
  });

  it("盒模型变量被核心样式消费，死字段已有兜底", () => {
    const base = readFileSync("packages/engine/styles/base.css", "utf8");
    expect(base).toMatch(/--nl-pad/);
    expect(base).toMatch(/box-sizing:\s*border-box/);
    expect(base).toMatch(/\[data-items="baseline"\]/);
    expect(base).toMatch(/\.nl-list\s*\{[^}]*gap:\s*var\(--nl-gap/);
    expect(base).toMatch(/--nl-min-w/);
  });
});
