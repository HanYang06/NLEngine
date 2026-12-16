# 静态 tree 构建

> 状态：已落地（GitHub #41）。它是可选的构建期入口，不新增表示：仍然产出协议里的 `TreeDocument`。

## 入口

从 `@hanyang06/nlframework/build` 导入（可选子路径，不进入浏览器根入口）：

```ts
import { buildStaticTree, serializeTreeDocument } from "@hanyang06/nlframework/build";
import { basicKinds } from "@hanyang06/nlframework/components-basic";

const doc = buildStaticTree((sdk) => sdk.app({ layout: [sdk.text({ text: "你好" })] }), {
  kinds: basicKinds,
});
const json = serializeTreeDocument(doc, { pretty: true });
```

`buildStaticTree(build, options?)` 把一个 `(sdk) => 根节点` 的 builder 变成 `TreeDocument`。builder 只依赖公开 Sdk API，可在 Node、浏览器或构建脚本中运行；产物交给 `Engine.install` 或 `renderToHtml` 即可。

```ts
interface StaticTreeBuildOptions {
  kinds?: Record<string, Kind>; // 与 EngineOptions.kinds 同语义，参与构建期校验
  maxDepth?: number;
  pages?: TreeDocument["pages"];
  active?: string;
  data?: Record<string, unknown>; // 可选初始数据快照
  newId?: () => string;
}
```

- 默认 ID 是从 `0000000000000001` 开始的 16 位小写十六进制，按 builder 创建节点的顺序分配（JavaScript 先求值子节点，所以子节点 ID 常早于父节点）。同一 builder 重复执行得到相同文档和逐字节相同的规范 JSON。
- 需要位置无关或外部 ID 规则时传 `newId`。注意默认顺序 ID 在结构中间插入节点后会重排其后的序号；它保证确定性，不承诺跨结构版本的 diff 稳定。
- `serializeTreeDocument(doc, { pretty? })` 递归按键名排序后输出 JSON，可用于缓存键、diff 和入库产物；解析回来仍是同一棵 `TreeDocument`。
- 默认只固化结构：`bind` / `collection` 保留，`data` 默认 `{}`，动态数据仍由运行时消息提供。需要初始快照时再传 `data`。

## 构建期校验

`@hanyang06/engine` 导出 `validateTreeDocument(doc, { kinds?, maxDepth? })`，返回与 Engine 相同形状的 `ValidationIssue[]`。它复用 Engine install 预检的同一段规则：节点/kind 命名、重复 id、settings 类型与未知字段、slot、a11y、事件名、bind 路径、collection、页面与 active、IDREF、带 data 时的集合形状、深度。

构建期比运行期更严格：未知 kind 也算问题（运行期 Engine 仍保留 `unknown` 兜底渲染并记 `kind` fault，因此两者在该点的处理不同）。`buildStaticTree` 只要得到任何 issue 就抛 `StaticTreeBuildError`，其 `issues` 可直接输出给构建日志。

动态数据仍由运行时校验；只在传了 `data` 快照时才会检查该快照的集合形状。

## 示例

`apps/static-tree/` 是运行示例：`npm run static-tree:build` 运行 `buildStaticTree(definePage, { kinds: basicKinds })` 并写出树文件 dist/tree.json；`index.html` 里的 loader 用真实 Engine 加载它。`bad-build.mjs` 故意返回非法 order 的树，构建以非零退出。执行 `npm run verify:static-tree` 可一次验证产物合法、重复构建一致、浏览器可加载和坏树构建失败。

## 边界

- 不替代 [SSR 首屏](../design/ssr.md)：静态 tree 仍需要执行脚本变成 DOM；要在不执行脚本时读到正文，用 `@hanyang06/nlframework/ssr`。
- 不实现 first-paint 设计稿里的原型克隆或分块装载；当前仍是整棵树同步装载、窗口化与分块装载。
- 不做 hydration；客户端仍按普通 `install` 建 DOM。静态 tree 的确定 ID 为后续 hydration 提供可复现输入。
