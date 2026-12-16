# SSR 首屏示例

这个示例在 Node 里用同一个 `@hanyang06/engine` 和一个小型 `ServerHost` 渲染 `TreeDocument`，再由 `renderToHtml` 序列化成 HTML。浏览器不执行脚本时也能读到正文；脚本到达后，`client.js` 用普通 `install` 清掉服务端 DOM 并按同一棵树重建（不做 hydration）。

## 跑

```bash
npm run build
npm run ssr:build
npm run demo                          # 然后打开 /apps/ssr/dist/index.html
npm run verify:ssr
```

`ssr:build` 生成 `apps/ssr/dist/index.html`（被 gitignore，不提交）。`verify:ssr` 会分别以禁用脚本与启用脚本的浏览器验证首屏正文和普通 install 接手。

## 文件

- `page.mjs`：用 SDK 造一份确定的 TreeDocument，服务端与客户端共用。
- `build.mjs`：调用 `@hanyang06/nlframework/ssr` 的 `renderToHtml`，并补上 `<head>`、样式和导入映射。
- `client.js`：脚本到达后的普通 `install` 入口。
- `styles.css`：这个示例自己的页面样式。

## 边界

- 只做 SSR 首屏；不做 hydration，不保留服务端 DOM、输入值或焦点。
- SSR 适配器不管理 `<head>` / 样式表 / 路由；标题、描述和资源链接属于应用。
- `value` / `checked` 这类活属性不写进 HTML；`disabled` / `required` / `readonly` 作为静态属性保留。
- 集合实例的 id 仍由 Engine 的 `newId` 生成；需要确定性静态输出时在 `renderToHtml` 的选项里传入 `newId`。
- 示例里的资源用仓库根路径（`/packages/...`、`/apps/ssr/...`），真实站点要按自己的部署前缀替换。
