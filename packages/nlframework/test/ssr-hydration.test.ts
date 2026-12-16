import { describe, expect, it } from "vitest";
import { renderToHtml } from "../src/ssr.ts";

const id = (n: number) => n.toString(16).padStart(16, "0");

describe("SSR 与 hydration 的输入初值", () => {
  it("input 的 value 与 checkbox 的 checked 静态初值序列化进 HTML", () => {
    const html = renderToHtml({
      schema: "dendro.tree/1",
      version: 1,
      root: {
        id: id(1),
        kind: "app",
        order: 0,
        layout: [
          { id: id(2), kind: "input", order: 10, settings: { value: '初始 "值"', placeholder: "名字" } },
          { id: id(3), kind: "checkbox", order: 20, settings: { label: "记住", checked: true } },
        ],
      },
    });
    expect(html).toContain('value="初始 &quot;值&quot;"');
    expect(html).toContain("checked");
    expect(html).toContain("记住");
  });
});
