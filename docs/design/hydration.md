# Hydration：认领服务端 DOM

> 状态：首版已落地（GitHub #44）；能力边界与限制见本文和 [status.md](../status.md)。

SSR 让 HTML 先显示；hydration 让浏览器里的同一个 Engine 认领这些 DOM，而不是 `install()` 先 `host.clear(container)` 再逐个 `create`。这里仍只有一个表示：服务端 Host 渲染并序列化的是同一棵树的 DOM，客户端只把这些 DOM 元素还原成 Engine 的 Handle，不解析 HTML 回树、不新增模板或第二套渲染路径。

## 公开 API

```ts
engine.hydrate(doc): boolean
```

- 成功返回 `true`：不 `clear`、不 `create`、不 `insert`；既有元素被认领为 Handle，绑定与事件通过正常 Engine 生效，`mounted` 钩子照常执行。`DomHost.created` 不增加，`engine.stats.created` 为 0。
- 失败返回 `false`：先记 `hydration` fault（含原因），再调用完整 `install(doc)` 清空重建；不会悄悄接管一半。
- `hydrate` 是本地启动 API，不是协议消息；版本推进仍只由 `install` / 其他入站消息负责。

扩展点（公共增量）：`Kind.hydrate?(ctx, el): Handle | null`（`defineKind` 也接受同名钩子）；`Host` 增加可选只读 `claim(root, id)`、`getAttr(el, name)`、`query(root, selector)`（`DomHost` 与 FakeHost 已实现）。核心 kind 的 hydrate 钩子只使用这些只读 Host 方法，不直接碰 DOM。

## 首版可 hydrate 的树

- **仅空白 Engine**（store 为空）、无 `pages`、无 `collection` 的树。带集合的树需要稳定实例 id，本版明确拒绝并回退 `install`（页面仍正常显示）。
- 仅当树里每个 kind 都有 `hydrate` 钩子。核心支持：`app / column / row / grid / list / text / button / input / checkbox / image / link / spinner / modal / tabs / tab`。
- 暂不支持：`textarea / select / radio`（动态选项或活值规则）、基础组件（`card / table / item` 等未 opt-in）、collection、pages。不支持的树走 `hydration` fault + 完整 `install` 回退。
- 同一份 TreeDocument 必须既用于 SSR 又用于客户端 `hydrate`；`input` 的初始 `value`、`checked` 现在由 ServerHost 序列化进 HTML（`textarea` 等仍不序列化）。服务端渲染与客户端 hydrate 必须使用同版本 kind 与同文档。
- 校验内容：根必须唯一顶层、按 `data-nl-id` 找回每个节点、`data-kind` 与 Handle 结构（parts）匹配、各容器直接 `data-nl-id` 子元素顺序与树一致。任一不符即 fault + 回退。首版不逐字符比较文本/属性，也不会自动修正同结构的旧内容；那属于“同文档”契约内的事，超出结构校验范围。
- 额外游离节点、文本差异与属性漂移不在当前结构校验内；不承诺接管非同源手写 HTML。

## 状态保留

由于成功路径不调用 `kind.update`（SSR 已按同文档写好了静态结构），以下 live 状态在脚本到达前存在时会保留：

- 输入框当前 `value`（用户已输入的内容）与焦点；`checkbox` 的当前 `checked`、`select` 暂不支持；
- 已有的文本选区、输入法合成状态和滚动位置随既有元素保留（Element 本身不被替换）；
- 后续 data/patch 更新照常通过 Engine 更新已认领元素，事件由 `bindEvents` 委托容器，点击可触发。

初始值由 SSR 输出提供；如果用户未改过，`input` 的 value / checkbox 的 checked 与普通 install 结果一致。SSR 目前不序列化 textarea/select 的活值，因此它们不支持 hydrate。

## 失败与回退

失败原因例子：节点缺失、缺 kind 内部 part、`data-kind` 不一致、子元素顺序不一致、kind 没实现 hydrate、树含 collection/pages、Host 没有读取能力、Engine 非空白。此时：

1. 把已临时认领的 handle 清掉（未改 DOM），不触发 destroy；
2. `fault("hydration", "hydration 失败：…；已回退为完整 install")`；
3. 调用 `install(doc)`：清空既有 DOM、按原路径重建。

回退是可观测且完整的，会失去脚本前用户状态和旧元素身份。

## 验证

- `packages/engine/test/hydration.test.ts`（FakeHost）：成功不 clear/create、元素/part 身份、焦点、live value/checked、事件与 data 更新；缺 part、顺序错、select 不支持时 fault + 完整回退。
- `packages/nlframework/test/ssr-hydration.test.ts`：input 的 `value` 与 checkbox 的 `checked` 静态初值出现在 SSR HTML。
- `apps/hydration/` + `npm run verify:hydration`（真浏览器）：服务端 HTML 带初值；延迟 `client.js` 让用户先输入/取消勾选/聚焦，放行后 `Engine.hydrate` 保留同一元素身份、值与焦点，`DomHost.created` 0→0，按钮事件更新绑定文本；`?mismatch=1` 走 `hydration` fault + 完整回退。
- `npm run hydration:build` 生成 `apps/hydration/dist/index.html`；`verify:hydration` 已加入 `verify:all`。

## 边界 / 后续

- 集合实例 id（#25 / 静态 tree 的 id 分配）仍是 hydration 的前置；当前通过“明确拒绝 + install 回退”保证正确性，下一步可注入确定性实例 id 后再支持。
- 窗口化/按视口换结构的树与 hydration 的冲突未解决：首版不含 collection/window，遇到时回退。
- 首版不检测同结构的内容漂移，不支持第三方手写 HTML 或服务端/客户端不同源码；需要先让同一个 TreeDocument 成为两端输入。
- 请求期 SSR 服务、流式 hydration、局部 hydration 不在本版。
