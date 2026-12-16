# 静态 tree 示例

在 Node 里用 `buildStaticTree` 把同一个 SDK builder 变成确定性的 `TreeDocument`，写出 `dist/tree.json`；浏览器端的 `loader.js` 只 fetch 这份 tree 并交给真实 Engine 装载。

## 跑

```bash
npm run build
npm run static-tree:build   # 写 apps/static-tree/dist/tree.json（被 gitignore）
npm run demo                # 打开 /apps/static-tree/index.html
npm run verify:static-tree
```

## 文件

- `page.mjs`：同一份 app 定义，`definePage(sdk)` 返回根节点。
- `build.mjs`：调用 `@hanyang06/nlframework/build` 的 `buildStaticTree`，使用基础组件 kinds，并稳定序列化到 dist。
- `loader.js` / `index.html`：浏览器读取产物并 `engine.install(doc)`。
- `bad-build.mjs`：故意返回非法 order 的树，证明坏树会让构建失败。

静态 tree 只算结构；`bind` / `collection` 保留，业务数据在运行时通过消息到达。它不替代 SSR HTML；需要不执行脚本也有正文时用 SSR 适配器。
