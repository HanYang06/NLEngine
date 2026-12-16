/**
 * 同一份 app 定义：构建脚本交给 buildStaticTree，浏览器最后加载产出的 TreeDocument。
 * 这里只使用公开的 Sdk builder（核心 kind + 基础组件）。
 */
export function definePage(sdk) {
  return sdk.app({
    layout: [
      sdk.column({
        class: "static-tree-page",
        slot: { gap: 16 },
        layout: [
          sdk.text({ text: "NLFramework · 静态 tree", kind: "muted" }),
          sdk.text({
            text: "构建期就算好结构，运行时只装载。",
            kind: "title",
            a11y: { role: "heading", level: 1 },
          }),
          sdk.text({
            text: "这份页面来自 dist/tree.json：tree 由构建脚本用 Sdk 在 Node 里构造，经 Engine 的同一套规则校验，再被浏览器里的 Engine.install 加载。",
            class: "static-tree-lead",
          }),
          sdk.table({
            caption: "构建产物",
            columns: [
              { value: "file", label: "文件" },
              { value: "what", label: "内容" },
            ],
            rows: [
              ["dist/tree.json", "确定性 ID 的 TreeDocument"],
              ["build.mjs", "buildStaticTree(builder) + validateTreeDocument"],
            ],
          }),
          sdk.row({
            class: "static-tree-cards",
            slot: { gap: 12, flow: "row-wrap" },
            layout: [
              sdk.card({
                title: "结构确定",
                text: "同一 builder 每次构建得到相同 ID 与 JSON。",
                meta: "build",
              }),
              sdk.card({
                title: "规则复用",
                text: "校验来自 Engine：未知 kind、重复 ID、非法字段都在构建期报错。",
                meta: "validate",
              }),
            ],
          }),
        ],
      }),
    ],
  });
}
