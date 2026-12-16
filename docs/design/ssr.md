# SSR 与单一表示的边界

> 状态：SSR 第一阶段已落地（可选适配器）；hydration 作为独立能力已落地，见 [hydration.md](hydration.md)。现状见 [status.md](../status.md)。

SSR（服务端渲染）指 HTTP 响应里已经包含界面内容的 HTML，浏览器在脚本执行前就能显示，抓取器不执行脚本也能读到内容。它回答的是“第一份内容怎么到浏览器”，不决定后续更新怎么走。hydration（客户端接管已有 DOM）是 SSR 之后的一项独立优化，SSR 可以不做 hydration。

## 与现有能力的关系

[远程驱动](remote.md)是服务端 SDK 造树、通过远程传输（例如 WebSocket）发给浏览器，再由浏览器里的 Engine 建 DOM。它解决结构由谁计算，首屏仍然是空壳，不属于 SSR。把初始树嵌进 HTML 再让客户端引擎装载也一样：减少了数据往返，但在 JavaScript 执行前没有界面内容，社交预览和不执行脚本的抓取器仍然读不到正文。SSG 与 SSR 共用同一条渲染路径，区别只是生成时机在构建期还是请求期。

真正无法绕开的约束只有一个：浏览器在脚本执行前只认 HTML 里的内容。如果公开页面要求搜索收录、分享预览或弱网首屏有正文，就必须让首屏 HTML 自带这些内容。内部应用、Electron/WebView 这类本来就运行脚本的场景不需要，可以继续只做 CSR；这是一项产品取舍，不是框架必须默认承担的能力。

## HTML 的位置

现有规则只保留树和 DOM，禁止 HTML 字符串渲染。SSR 与它的冲突只在字面上：服务器要把输出交给浏览器，最终只能序列化成 HTML。

边界可以这样划：HTML 是已经渲染出的 DOM 在网络边界的序列化形式，不是第三种保留的表示。服务端让同一个 Engine、同一套 kind 通过一个服务端 Host 产生输出结构，再把它序列化为 HTML；浏览器解析出的仍是 DOM。框架不新增 HTML 模板、不把 HTML 再解析回树、不用 HTML 字符串做 diff 或更新。只要存在“树 → HTML”与“树 → DOM”两条独立渲染路径，就仍然违规。

相应地，规则里“不引入 HTML 字符串渲染”要收窄为“不引入第二套 HTML 渲染器或模板；允许把引擎已经渲染出的 DOM 在响应边界序列化”。[Host](../reference/engine-api.md) 继续是唯一输出边界，服务端 Host 和序列化器属于可选适配器，不进入 Engine；引擎核心仍然零依赖、不碰浏览器全局。适配器可以在自己的包里使用服务端 DOM 实现，但那是适配器的依赖，不是引擎的。

## 会碰到但不属于 DOM 的问题

服务端 Host 没有布局、焦点、事件、视口和滚动，SSR 给的是第一帧内容，不是完整交互。首屏 HTML 还要带上正确的样式表、标题和元数据；这些属于应用或适配器，不能让 Engine 管 `document.head`。

服务端和客户端必须从同一棵树出发。若服务端按一份数据渲染、客户端却先装另一份树，用户会看到内容被替换；需要把同一份 TreeDocument 作为初始快照下发，或保证两端从完全相同的来源构建它。客户端视口只有启动后才知道，窗口化集合、按视口在服务端换结构的分支，到浏览器里都可能变成另一棵树；服务端响应不能承诺它就是最终 UI。输入值、勾选、焦点、选区、输入法合成状态和滚动位置也不在 HTML 字符串里。

另外，集合实例的 id 目前由 `Engine` 的 `newId` 在客户端随机生成，服务端和客户端各渲染一次会得到不同的 id。这不影响“客户端重建”的 SSR，但服务端 DOM 无法靠 id 直接接管。

## hydration 是另一项能力

> 后续：hydration 已通过独立 API `Engine.hydrate` 落地（首版边界见 [hydration.md](hydration.md)）；本节保留 SSR 第一阶段不做 hydration 的设计记录，`apps/ssr` 仍演示普通 install。

当前 `install` 先 `host.clear(container)`，再由每个 kind 的 `create` 建出新 DOM；没有认领已有元素的路径。真正的 hydration 要让 Renderer 和 kind 把已有 DOM 还原成句柄，绑定事件和状态，按适当时机运行 `mounted`，并且在不匹配时明确 fault 或回退，不能悄悄接管一半。它还需要稳定的实例 id，以及浏览器状态保留的规则，会触及身份和更新语义，应当单独设计。

## 第一阶段做法（已落地）

1. “同一 Engine、服务端 Host、在响应边界序列化 DOM”是已接受的边界，不新增 HTML 模板或编译器。
2. 可选适配器在 `@hanyang06/nlframework/ssr` 子路径（`packages/nlframework/src/ssr.ts`）：`ServerHost` 实现 `Host`，`renderToHtml(doc, { kinds?, newId? })` 用同一个 `Engine` 安装 `TreeDocument` 并返回 HTML 片段；校验或运行时 fault 抛 `SsrRenderError`，不返回半截正文。构建期和请求期共用这个入口。
3. 第一阶段 apps/ssr 示例不做 hydration：HTML 先显示，脚本到达后浏览器恢复到普通 `install`，清掉服务端 DOM 再按同一棵树重建。它满足正文首屏和收录；代价是两次建 DOM、首屏内容在脚本前不可交互、不保留之前的输入和焦点。先限定在内容优先的公开页面，交互应用继续 CSR。
4. hydration 现已作为独立 opt-in 能力落地（`Engine.hydrate`，见 [hydration.md](hydration.md)）；`apps/ssr` 的普通 install 演示保持不变。

可执行示例在 `apps/ssr/`：`npm run ssr:build` 生成被 gitignore 的 `apps/ssr/dist/index.html`，`npm run verify:ssr` 在禁用脚本时读正文、启用脚本后确认普通 `install` 替换了服务端节点。单测在 `packages/nlframework/test/ssr.test.ts`。

限制：`ServerHost` 会为 `input` 序列化初始 `value` / `checked`（hydration 用），`textarea` / `select` 的活值仍不序列化；静态 `disabled` / `required` / `readonly` 保留。它也不处理 `<head>`、路由、事件、焦点和滚动；集合实例的 id 仍由 Engine 的 `newId` 生成。`ServerHost` 不依赖 Node API，但当前只在 Node 示例与测试中使用。

以下做法不再考虑：只放静态壳或只注入初始树却声称支持 SSR；从树直接拼 HTML 的第二渲染路径；把 hydration 当作 SSR 的前置条件。

## 已确认的选择

- DOM 序列化为 HTML 只发生在响应边界；其余 HTML 渲染仍然禁止。
- 第一阶段的 `renderToHtml` 同时可用于构建期静态页和请求期；示例只做构建期静态页。
- `apps/ssr` 的普通 install 示例中脚本到达前不交互、不保留用户状态；hydration 已是独立 opt-in 能力（`Engine.hydrate`），见 [hydration.md](hydration.md)。
- 当前只在 Node 示例与测试中验证；适配器没有使用 Node 专属 API。

## 相关

- [one-representation.md](one-representation.md)：为什么只有树和 DOM，以及为什么构建产物不是 HTML。
- [first-paint.md](first-paint.md)：整棵树先到、数据分块到达的首屏设计。
- [remote.md](remote.md)：服务端 SDK 加浏览器引擎的远程驱动。
- [windowing.md](windowing.md)：视口和滚动为什么留在客户端。
