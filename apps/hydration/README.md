# Hydration 示例

同一份 `TreeDocument`：`build.mjs` 用 `renderToHtml` 输出真实 HTML，`client.js` 用 `Engine.hydrate(doc)` 认领服务端 DOM（不 clear、不 create），只绑定事件；输入值/焦点/勾选在脚本到达前已经存在时被保留。

```bash
npm run hydration:build
npm run verify:hydration
```

打开 `?mismatch=1` 会故意去掉根节点的 `data-kind`，触发 `hydration` fault 并完整回退普通 `install`。

首版边界：仅空白 Engine、无 pages、无 collection；支持核心 app/column/row/grid/list/text/button/input/checkbox/image/link/spinner/modal/tabs/tab。textarea/select/radio、集合实例、基础组件（card/table 等）暂走明确 fallback（fault + install 重建）。
