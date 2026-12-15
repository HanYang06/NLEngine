import { describe, expect, it } from "vitest";
import { Sdk } from "../../sdk-ts/src/index.ts";
import { basicKinds } from "../../components-basic/src/index.ts";
import { SsrRenderError, renderToHtml } from "../src/ssr.ts";

const counter = () => {
  let n = 0;
  return () => (++n).toString(16).padStart(16, "0");
};

describe("SSR：同一 Engine + 服务端 Host", () => {
  it("输出核心 kind 的正文、无障碍属性、slot 样式与转义", () => {
    const sdk = new Sdk({ newId: counter() });
    const doc = sdk.document(
      sdk.app({
        layout: [
          sdk.column({
            slot: { gap: 12 },
            layout: [
              sdk.text({ text: "欢迎 <NL>", kind: "title", a11y: { role: "heading", level: 1 } }),
              sdk.button({
                text: "开始",
                class: "cta",
                dir: "rtl",
                slot: { padding: 10, size: { width: 120 }, zIndex: 2 },
                on: { click: "action.go" },
              }),
              sdk.image({ src: "/a.png", alt: '图 "一" <x>' }),
            ],
          }),
        ],
      }),
    );
    expect(typeof document).toBe("undefined");
    const html = renderToHtml(doc);
    expect(html).toContain('class="nl-app"');
    expect(html).toContain("欢迎 &lt;NL&gt;");
    expect(html).toContain('role="heading"');
    expect(html).toContain('aria-level="1"');
    expect(html).toContain('class="nl-button cta"');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("--nl-gap: 12px");
    expect(html).toContain("--nl-w: 120px");
    expect(html).toContain("width: 120px");
    expect(html).toContain("z-index: 2");
    expect(html).toContain('src="/a.png"');
    expect(html).toContain('alt="图 &quot;一&quot; &lt;x&gt;"');
    expect(html).toContain("<img ");
    expect(html).not.toContain("</img>");
  });

  it("传入基础 kind 后，card 与 table 也由同一个 Engine 的 Host 输出", () => {
    const sdk = new Sdk({ newId: counter() });
    const doc = sdk.document(
      sdk.app({
        layout: [
          sdk.card({ title: "卡片标题", meta: "12:30", text: "卡片正文" }),
          sdk.table({
            caption: "成员",
            columns: [
              { value: "name", label: "姓名" },
              { value: "role", label: "角色" },
            ],
            rows: [
              ["Ada", "维护"],
              ["Lin", "QA"],
            ],
          }),
        ],
      }),
    );
    const html = renderToHtml(doc, { kinds: basicKinds });
    expect(html).toContain('class="nl-card"');
    expect(html).toContain("卡片标题");
    expect(html).toContain("卡片正文");
    expect(html).toContain("<table ");
    expect(html).toContain('class="nl-table"');
    expect(html).toContain("<caption");
    expect(html).toContain('<th scope="col">姓名</th>');
    expect(html).toContain("<td>Ada</td>");
    expect(html).toContain("<td>QA</td>");
  });

  it("正文与属性都做 HTML 转义，用户字符串不会变成标签或属性", () => {
    const sdk = new Sdk({ newId: counter() });
    const doc = sdk.document(
      sdk.app({
        layout: [
          sdk.text({ text: '<script>alert("x")</script>&' }),
          sdk.image({ src: "/a.png", alt: '" onerror="alert(1)' }),
        ],
      }),
    );
    const html = renderToHtml(doc);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;&amp;");
    expect(html).toContain('alt="&quot; onerror=&quot;alert(1)"');
  });

  it("契约或运行时 fault 会抛 SsrRenderError，不返回半截正文", () => {
    const sdk = new Sdk({ newId: counter() });
    const doc = sdk.document(sdk.app({ layout: [sdk.text({ text: "正常" })] }));
    (doc.root.layout![0]!.settings as Record<string, unknown>).nope = 1;
    let caught: unknown;
    try {
      renderToHtml(doc);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(SsrRenderError);
    const error = caught as SsrRenderError;
    expect(error.faults.length).toBeGreaterThan(0);
    expect(
      error.faults.some((fault) => fault.name === "settings" && fault.message.includes("不在契约里")),
    ).toBe(true);
    expect(error.message).toContain("fault");
  });
});
