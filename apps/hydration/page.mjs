import { Sdk } from "../../packages/sdk-ts/dist/index.js";

/** 同一份 TreeDocument 既给 SSR 渲染，也给浏览器 hydrate；id 由 Sdk 稳定生成。 */
export function buildDocument() {
  let seq = 0;
  const sdk = new Sdk({ newId: () => (++seq).toString(16).padStart(16, "0") });
  const root = sdk.app({
    order: 0,
    layout: [
      sdk.column({
        order: 10,
        class: "hydration-page",
        slot: { gap: 16 },
        layout: [
          sdk.text({
            order: 10,
            kind: "title",
            a11y: { role: "heading", level: 1 },
            text: "先有 HTML，再接管它。",
          }),
          sdk.text({
            order: 20,
            kind: "muted",
            text: "这是服务端渲染的 DOM。脚本到达后由 Engine.hydrate 认领，不 clear、不重新 create。",
          }),
          sdk.text({ order: 30, text: "等待交互", bind: { text: "status.label" } }),
          sdk.input({
            order: 40,
            value: "初始值",
            placeholder: "输入你的名字",
            name: "name",
          }),
          sdk.checkbox({ order: 50, label: "记住这个选择", checked: true }),
          sdk.button({ order: 60, text: "点我更新", on: { click: "action.hello" } }),
        ],
      }),
    ],
  });
  return sdk.document(root, { data: { status: { label: "等待交互" } } });
}
