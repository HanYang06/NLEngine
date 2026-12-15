# SDK、主题与 Python API

`Sdk` 在 TypeScript 中造树、发消息、收消息；高层 `Handle / Ui / App / Router` 是实验层。主题控制器在同仓库的 `@hanyang06/theme`；Python SDK 是同一套消息协议的另一种实现。相关：[protocol.md](protocol.md)、[kinds.md](kinds.md)、[responsive.md](responsive.md)、[remote.md](../design/remote.md)。

`npm i @hanyang06/nlframework` 是聚合安装入口：一次安装带上五个运行时包，根入口重导出 engine、基础组件、主题与 `Sdk`，`/engine` 等五个原包子路径镜像原包 API，另有 `/ssr` 做服务端预渲染；详见 [nlframework 包 README](../../packages/nlframework/README.md)。原有单包导入方式继续有效。

入口：[api.md](api.md)。

## Sdk（TypeScript，低层）

```ts
const sdk = new Sdk({ newId? });
```

| 方法                                                                | 说明                                                                                                                                                        |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sdk.button({ text })` 等                                           | 每种 kind 一个方法（含基础组件包的 card / item / panel / split / table / date / popover / drawer / toast / skeleton），参数带类型（从 `kinds.json` 生成）。 |
| `sdk.node(kind, init)`                                              | 泛型版；settings 字段平铺写，契约外字段当场抛错。                                                                                                           |
| `sdk.customNode<Settings>(kind, init)`                              | 自定义 kind 的入口：kind 任意字符串，`settings` 有泛型类型；不按内置 `KIND_FIELDS` 校验，字段留给引擎 `defineKind.fields`。                                 |
| `sdk.collection({ source, key, templates, select?, window? })`      | 数据驱动的子节点配置。                                                                                                                                      |
| `sdk.stack(children)`                                               | 把 `order` 排成 10、20、30。                                                                                                                                |
| `sdk.document(root, { pages?, active?, data? })`                    | 组装成可发的文档；给没写 `order` 的节点按 layout 位置补 `10 / 20 / 30…`。                                                                                   |
| `sdk.windowSlice(all, { offset, viewport, itemHeight, overscan? })` | 窗口化切片。                                                                                                                                                |
| `sdk.createId()`                                                    | 和 `node()` 共用的 id 出生器。                                                                                                                              |

发消息（`connect(send)` 之后）：`install` / `replace` / `insert` / `patch` / `remove` / `move` / `data` / `activate` / `focus` / `scrollTo`，每条自动带 `base = 已确认版本 + 在途条数`。同步直连和异步通道连发都不会 stale；收到 `resync` 时以引擎的版本为准。

收消息：`receive(msg)` 之后用 `onEvent` / `onFault` / `onResync` / `onGeometry` / `onViewport` 注册回调（各自返回退订函数，另有对应的 `offX`）；`version` 是引擎回执的当前版本。节点的 `on` 事件名在 TS 中限定为 `EventType`，拼错事件名编译期报错；运行时仍会记 `fault("event")`。

集合实例内的事件额外带 `collectionId` / `itemKey`；TS 的 `SdkEvent` 和 Python 回调收到的 dict 都会保留这两个字段（见 [events.md](events.md)）。

断点：`BREAKPOINTS` 是 `{ md: 640, lg: 1024 }`，`breakpointOf(width)` 返回 `sm` / `md` / `lg`。CSS 媒体查询里必须写同样的字面量（自定义属性不能进媒体条件），`packages/sdk-ts/test/responsive.test.ts` 会核对两边一致。

### 自定义 kind

`customNode` 只接受节点字段和 `settings`（settings 不能平铺到顶层），返回普通 `SdkNode`，可交给 `sdk.document()` / `sdk.install()`。引擎那边先用 `defineKind({ name, fields })` 注册同一个 kind；SDK 不校验自定义 settings，字段契约由 `defineKind.fields` 的引擎校验兜住。`sdk.node()` 的封闭 `KindName` 联合保持不变。

```ts
type VideoSettings = { src: string; poster?: string };
const player = sdk.customNode<VideoSettings>("video", { settings: { src: "movie.mp4" } });
```

建议用 `type` 别名写 settings（`interface` 可能不满足 `Record<string, unknown>` 的泛型约束）。

## 高层应用层（实验）

从 `@hanyang06/sdk` 一并导出，**没有稳定性承诺**：`apps/notes` 与 `apps/responsive` 在用，但仍按实验层对待。

| 导出                                                                                                              | 作用                                                                                                                         | 已知问题                                                          |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `Handle`                                                                                                          | 可变子树：`add` / `insertBefore` / `remove` / `moveTo` / `set` / `on` / `bind` / `find` / `clone` / `toNode`                 | `bind` 挂载后禁用；构造器收到 `layout` 会直接报错（用 `add()`）。 |
| `Ui` / `createUi(sdk)`                                                                                            | 句柄树 + 组件工厂 + 一次性 `mount()`；`ui.make(kind, init)` 是覆盖全部已知 kind 的通用工厂；`dispose()` 解绑 resync 并停用。 | —                                                                 |
| `defineComponent` / `ComponentRegistry` / `definePackage`                                                         | 组件定义、登记、打包。                                                                                                       | 同名重复登记会抛错。                                              |
| `App` / `createApp` / `Router` / `Outlet` / `definePage`                                                          | 壳 + 路由 + 页面加载；页面槽常驻，换页只走引擎 `activate`；`apps/notes` 是 dogfood 示例。                                    | —                                                                 |
| `layoutComponents` / `layoutPackage`（`PageDef` / `SectionDef` / `CardDef` / `StackDef` / `GridDef` / `FormDef`） | 预置布局组件；样式在 `@hanyang06/sdk/styles.css`（layout.css），类名统一 `nl-layout-*` / `nl-page*` / `nl-section*`。        | —                                                                 |

### App / Router 的初始路由与未匹配

`createApp({ sdk, shell, routes, fallback?, initial? })` 构造时建好 shell、页面槽并挂载。`initial` 可以传 `PageDefinition`，也可以传字符串：以 `/` 开头按 path 解析（例如 `/users/42`），否则先按页面名、再按 path。传了 `initial` 时构造就发起导航；同步组件的首屏在 `createApp` 返回时已经有内容。`app.ready` 是这次初始导航的 `Promise<RouteResult>`（没传 `initial` 为 `null`），懒加载页面要 `await app.ready`。

没有 `initial` 时行为不变（页面槽为空）；可以 `await app.start()` 去 routes 第一页，或 `await app.start(pathOrPage)` 指定目标。`Router.install(active?)` 只建页面槽并 mount：`active` 只决定先激活哪个槽，不创建页面内容；内容由 `go` / `goPath` / `start` 创建。

`Router.resolve(path)` 只匹配、不导航，返回 `{ page, params } | null`。`await app.goPath(path)` 返回 `RouteResult`：`matched` 表示路由是否命中（fallback 不算命中），`usedFallback` 表示未命中后是否激活了 fallback；`state` / `handle` 是这次激活的状态与内容句柄，未命中且没有 fallback 时都是 `null`，当前页保持不变。`onChange` 只在确实激活页面时回调。

### 浏览器 history（可选）

`bindRouterHistory(app.router, window, options?)` 是可选适配器，从 `@hanyang06/sdk` 导出。SDK 不读取全局 `window`；传入目标只用到 `location`、`history` 和事件监听（类型 `HistoryTarget`），测试或其它宿主可以传自己的实现。绑定后立即按当前 URL 的 path 导航一次，并且 `popstate`（hash 模式还有 `hashchange`）驱动切换；`go` / `goPath` 切换成功会用 `pushState` 写入 URL，由 URL 触发的切换不会多写一条历史。`ready` 是首次导航的 `Promise<RouteResult>`，`stop()` 移除监听；事件导航失败调用 `onError`，不传则 `console.error`。

- `mode: "hash"`（默认）：读写 `location.hash`，URL 形如 `#/users/42`；会接管 hash，不要和页内锚点混用。
- `mode: "path"` + `base?`：读写 `location.pathname`，部署前缀可用 `base: "/app"`；服务端要把未命中的路径回退到入口 HTML，刷新深链才能工作。
- 没有 `path` 的页面不能从 URL 定位；`go(name)` 还能切到它，但不会写入地址。`:param` 段的参数会做 URL 编码。

```ts
const app = createApp({ sdk, shell, routes });
const history = bindRouterHistory(app.router, window, { mode: "hash" });
await history.ready;
// 离开页面或卸载时：history.stop();
```

使用 history 时 URL 是首屏来源，不需要同时传 `initial`。`apps/notes` 是 hash 模式的真浏览器示例：`verify:notes` 覆盖 URL 写入、Back/Forward、刷新与深链。

### 路由文档头（可选）

`PageDefinition` 可声明 `head`：`title` / `description` / `canonical`，以及 `meta`（任意 `<meta name="...">`）。值可以是字符串或 `(params) => string | undefined`。`bindDocumentHead(app.router, document)` 是 DOM 侧可选适配器：绑定后立即应用当前路由，之后在每次路由变化时同步 `document.title`、`<meta name="description">`、`<link rel="canonical">` 和其它 meta；切到 fallback 页面也按 fallback 的 head 更新。

适配器把绑定时的标题 / meta 当作基线：页面没有声明对应字段（或函数返回 `undefined`）时恢复基线，没有基线就移除适配器之前创建的标签。`stop()` 停止同步，已写入的值保持。`bindDocumentHead` 只通过传入的 document 操作文档，SDK 不访问全局 `document`。

```ts
const HomePage = definePage({
  name: "home",
  path: "/",
  component: Home,
  head: { title: "首页 · 站", description: "首页描述", canonical: "https://example.com/" },
});
bindDocumentHead(app.router, document);
```

### 路由切换体验（可选）

`bindRouteTransitions(app.router, window, options?)` 从 `@hanyang06/sdk` 导出，是 DOM 侧可选适配器。初始出现的路由不处理（不抢焦点、不滚动、不播报）；之后每次切换：

- `scroll`（默认 `true`）：窗口 `scrollTo(0, 0)` 回顶。
- `focus`（默认 `true`）：在新页内容根里找 `h1` / `[role="heading"]` / `h2`–`h6`，没有就用页面内容根本身；缺 `tabindex` 时设置 `tabindex="-1"`，再 `focus({ preventScroll: true })`。页面标题请声明 `a11y: { role: "heading", level: 1 }`。
- `announce`（默认 `"polite"`）：在 body 挂一个视觉隐藏的 `[data-nl-route-announcer]`，带 `aria-live` 与 `aria-atomic="true"`；文本默认取 `head.title`（参数函数按当前 params 求值），没有标题则用 `page.name`。可用 `announceText(state)` 覆盖，或 `announce: false` 关闭。

`stop()` 移除监听与播报区；`scroll: false` / `focus: false` 可分别关闭。`bindDocumentHead`、`bindRouteTransitions` 都只操作传入的 document / window，SDK 不读取全局对象。

```ts
bindDocumentHead(app.router, document);
bindRouteTransitions(app.router, window);
bindRouterHistory(app.router, window, { mode: "hash" });
```

## 主题（`@hanyang06/theme`）

`ThemeController` 是 `createThemeController` 返回的类；通常直接用工厂函数加 `defineTheme`。

```ts
const theme = createThemeController({
  themes: [defineTheme({ name: "dark", label: "深色", href: "/themes/dark.css" })],
  defaultTheme: "dark",
  preload?: boolean,
});
await theme.start();          // 读 localStorage，切到保存的主题
await theme.set("light");     // 换 link（带 generation 防抖），写 localStorage
theme.onChange((name) => {}); // 切换后回调
theme.destroy();
```

## Python

`packages/sdk-py/` 是按 src 布局的可安装包（`nl-sdk` 0.0.1，MIT，安装见 [Python SDK README](../../packages/sdk-py/README.md)）：`__init__.py` 覆盖 `node` / `stack` / `collection` / `document` / `window_slice` / 全部消息（含 focus、scrollTo）/ `receive` / `on_event` / `on_fault` / `on_resync` / `on_geometry` / `version`。`_builders.py` 由 `tools/gen-kinds.mjs` 从 `schema/tree/kinds.json` 生成，为 core + basic 的全部 kind 提供 `sdk.<kind>(**init)` 构建器（名单 `BUILDER_NAMES`）；`stack(children)` 给子节点排 10、20、30… 并返回新列表。目前没有 `on_viewport`。

与 TS 版相比仍有的差异：

- 构建器只接受 `**init`，没有 TS 那样逐字段的类型提示；`node(kind, ...)` 的 `kind` 仍是位置参数专用（因为 `text` 有个 settings 字段也叫 `kind`）。
- 不校验 settings 契约：未知字段会原样进 settings（TS 版会抛错）。
- 没有 `Handle` / `Ui` / `App` / `Router` 等实验高层。

Python 的接线和跨语言验证见 [remote.md](../design/remote.md)。
