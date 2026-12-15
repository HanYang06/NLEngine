import { Sdk } from "../../packages/sdk-ts/dist/index.js";

/** 同一个 TreeDocument 既给 SSR 构建，也给浏览器端的普通 install。 */
export function buildDocument() {
  let seq = 0;
  const sdk = new Sdk({ newId: () => (++seq).toString(16).padStart(16, "0") });
  const cards = [
    ["一棵树", "服务端和浏览器都从同一份 TreeDocument 出发。"],
    ["同一个 Engine", "服务端只是换了一个 Host 来接收引擎创建的节点。"],
    ["HTML 在边界", "结构由引擎渲染出来，再序列化成 HTML；没有第二套模板渲染器。"],
  ].map(([title, text], index) => sdk.card({ order: (index + 1) * 10, title, text, meta: "SSR" }));

  const root = sdk.app({
    order: 0,
    layout: [
      sdk.column({
        order: 10,
        class: "ssr-page",
        slot: { gap: 16 },
        layout: [
          sdk.text({ order: 10, text: "NLFramework · 内容优先的首屏", kind: "muted" }),
          sdk.text({
            order: 20,
            text: "先让 HTML 有正文，再让脚本接管。",
            kind: "title",
            a11y: { role: "heading", level: 1 },
          }),
          sdk.text({
            order: 30,
            text: "这是一页在 Node 里由 @hanyang06/engine 渲染的静态 HTML。禁用 JavaScript 时正文仍然完整；脚本到达后，浏览器会用普通 install 重建同一棵树，而不是 hydration。",
            class: "ssr-lead",
          }),
          sdk.table({
            order: 40,
            caption: "首屏链路",
            columns: [
              { value: "step", label: "步骤" },
              { value: "what", label: "做什么" },
            ],
            rows: [
              ["1", "SDK 造出一份 TreeDocument"],
              ["2", "SSR 适配器用真实 Engine 和 ServerHost 渲染"],
              ["3", "只把已经渲染的结构序列化成 HTML"],
              ["4", "脚本到达后走普通 install，不做 hydration"],
            ],
          }),
          sdk.row({
            order: 50,
            class: "ssr-cards",
            slot: { gap: 12, flow: "row-wrap" },
            layout: cards,
          }),
        ],
      }),
    ],
  });
  return sdk.document(root);
}
