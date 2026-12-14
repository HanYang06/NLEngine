# API 参考

按「谁在用」分：应用直接碰的是 `Engine`；要换渲染目标才碰 `Host`；要加组件才碰 `Kind`；发数据的那一半是 `Sdk`；再往上是**实验中的**高层层（`Handle` / `Ui` / `App`）。

状态与缺口见 [status.md](status.md)；待办见 [backlog.md](backlog.md)。

## Engine

```ts
new Engine({
  host,                 // 输出端口（浏览器用 DomHost）
  container,            // 挂载点
  kinds?,               // 额外的业务组件，和内置的合并
  newId?,               // id 出生器，默认 16 位随机；测试可注入
  onEvent?,             // 事件回调（也可以走协议）
  onFault?,             // 出错回调
  maxParked?,           // 换下来的页面最多留几个，默认 5
  maxDepth?,            // 树的最大深度，默认 10000（迭代实现，不再用于防爆栈）
});
```

### 更新与结构

| 方法                                             | 语义                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `install(doc)`                                   | 整棵树。冷启动、重连、状态未知时用；**先卸载旧树**（调用各组件的 `destroy`）再装新树       |
| `installChunked(doc, { chunkSize?, schedule? })` | 同上，但每 `chunkSize`（默认 500）个节点让出一次主线程；返回 `Promise<void>`               |
| `replace(at, node)`                              | 让 `at` 这棵子树等价于 node；`at` 自己的元素保留，kind 变了才重建；`node.id` 必须等于 `at` |
| `patch(at, set, unset?)`                         | 只改节点自己，路径写法 `"settings.text"`；值没变就什么都不做                               |
| `applyData(patch)`                               | 只发数据（RFC 7386 merge patch），引擎自己找归属节点重算                                   |
| `remove(at)`                                     | 删子树；删到当前页会把页面状态一起清掉                                                     |
| `insert(parent, node, before?)`                  | 在父节点下插入一棵新子树；指定 `before` 时插在它前面并重排兄弟 `order`                     |
| `move(at, parent, order?, before?)`              | 换父亲；不能挪进自己的子树                                                                 |
| `focus(at)` / `scrollTo(at, x, y)`               | 应用层要求聚焦或滚动目标节点；复合 kind 的 focus 目标由组件提供                            |

`order` 只决定兄弟顺序：重复或缺失都不报错，最终按 layout 位置兜底（稳定排序）；要显式排序就写 10 / 20 / 30。

`patch` 只允许写 `settings.*`（顶层已声明字段）、`slot`、`a11y`、`class`、`title`、`hidden`、`on`；`id`、`kind`、`layout`、`collection`、`bind`、`order` 是结构字段，分别走 replace / insert / move 等结构消息。settings 的类型与结构会一起校验，不再接受类型错的值。

### 页面

| 方法               | 说明                                     |
| ------------------ | ---------------------------------------- |
| `activate(pageId)` | 换页：旧的摘下来收着（不销毁），新的挂上 |
| `currentPage`      | 当前页面 id，没有就是 `null`             |

切走时会记住**焦点在哪、声明了 `slot.scroll` 的容器滚到哪**，切回来还回去；收起来的页面超过 `maxParked` 会真销毁。

### 其它

| 成员                                  | 说明                                                                                                                                                                                                 |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `receive(msg)`                        | 收一条协议消息，带 `base` 时会校验版本                                                                                                                                                               |
| `onOutbound(cb)`                      | 订阅引擎发出去的消息，返回取消订阅的函数                                                                                                                                                             |
| `version`                             | 当前版本号，apply 一条消息 +1（`install` 后为 1）                                                                                                                                                    |
| `stats`                               | 最近一次更新实际动了几个节点：`{ created, patched, removed }`                                                                                                                                        |
| `node(id)`                            | 按 id 拿节点数据                                                                                                                                                                                     |
| `dispatch(nodeId, type, value?)`      | 手动触发一个事件（宿主做事件委托时用）；会向上找最近的、绑了该类型事件的祖先。目标节点是标签页（`tab` kind 或 `a11y.role="tab"`）时，ArrowLeft/Right/Home/End 由引擎做焦点漫游并自动触发它的 `click` |
| `reportGeometry(id)`                  | 把某个节点的滚动位置和尺寸报出去                                                                                                                                                                     |
| `reportAllGeometry()`                 | 所有滚动节点重报一遍（窗口尺寸变化时用）                                                                                                                                                             |
| `reportViewport({width,height,dpr?})` | 视口尺寸报给外面（`{ t: "viewport" }`）。和几何一样是旁路消息：不推进版本、不计入 `messages`；服务端 SDK 靠它做响应式分叉                                                                            |
| `focus(at)` / `scrollTo(at, x, y)`    | 聚焦节点（复合组件用其 focusTarget）或设置节点滚动；非法/未挂载目标 fault                                                                                                                            |
| `store`                               | 平表 `id → 记录`，调试用                                                                                                                                                                             |
| `counters`                            | 累计计数：`messages` / `faults` / `resyncs` / `byCode`；回退率 = `resyncs / messages`                                                                                                                |

### slot：节点盒子

节点级覆盖只做布局相关的字段；数字按 px，字符串原样进 CSS（`%`、`clamp()` 都行）：

| 字段                                              | CSS 变量                                   | 语义                   |
| ------------------------------------------------- | ------------------------------------------ | ---------------------- |
| `size.width/height`                               | `--nl-w` / `--nl-h`                        | 宽高；所有 kind 都消费 |
| `minSize.*` / `maxSize.*`                         | `--nl-min-w/h` / `--nl-max-w/h`            | 最小 / 最大尺寸        |
| `padding`                                         | `--nl-pad`                                 | 内边距                 |
| `gap`                                             | `--nl-gap`                                 | 容器间距               |
| `grow` / `shrink` / `basis`                       | `--nl-grow` / `--nl-shrink` / `--nl-basis` | flex 子项              |
| `flow` / `justify` / `items` / `align` / `scroll` | `data-*`                                   | 排布与滚动             |

引擎树里的节点统一 `box-sizing: border-box`，默认 `padding: 0`；组件自己的 CSS 用 `var(--nl-*, 默认值)` 保留默认值，节点给了值就覆盖。颜色、圆角、定位不在树里——那些归 kind 的 CSS，`class` 是逃生口。响应式口径见 [responsive.md](responsive.md)。

## Host：换一个渲染目标要实现什么

```ts
interface Host {
  create(tag): El;
  setText(el, text): void;
  setAttr(el, name, value | null): void;   // null = 移除
  setClass(el, value | null): void;
  setVar(el, name, value | null): void;    // CSS 自定义属性
  setStyle?(el, name, value | null): void;   // 元素级实际 CSS 属性（slot 覆盖默认用）
  insert(parent, child, before): void;
  remove(parent, child): void;
  first(el): El | null;
  next(el): El | null;
  clear(el): void;
  destroy(el): void;

  // 可选，但给了才有对应能力
  readValue?(el): string | null;           // 受控输入
  setProp?(el, name, value | null): void;  // value / checked 必须走 property
  isComposing?(el): boolean;               // 输入法合成期间不写 value
  enterModal?(el): void;                   // 打开模态：宿主做焦点陷阱 + 初始聚焦
  exitModal?(el): void;                    // 关闭模态：解绑并归还焦点
  size?(el): { width, height };            // 几何回流
  scrollOf?(el): { x, y };
  setScroll?(el, x, y): void;
  activeElement?(): El | null;             // 换页保焦点
  focus?(el): void;
  contains?(root, target): boolean;        // 焦点是否落在复合 kind 内部
  isConnected?(el): boolean;               // 挂载后才触发初始 open 模态
}
```

浏览器实现见 `packages/engine/src/host-dom.ts`，测试用的假宿主见 `packages/engine/test/fake-host.ts` 与 `tools/fake-dom.mjs`。

### 浏览器侧的辅助函数

```ts
bindEvents(root, engine, host?);       // 事件委托；host 用于 compositionstart/end 标记
const stop = observeResize(root, engine); // 容器尺寸变化时 reportAllGeometry；返回取消函数
const stopViewport = observeViewport(engine); // window / visualViewport 变化 → reportViewport
const vp = readViewport();                    // { width, height, dpr }
```

注意：**不传 `host` 时输入法保护不会生效**。四个 app 都按 `bindEvents(container, engine, host)` 接线。

## 无障碍

节点的 `a11y` 会落到这些属性上：

| 字段          | 落到                                          |
| ------------- | --------------------------------------------- |
| `role`        | `role`                                        |
| `label`       | `aria-label`                                  |
| `description` | `aria-description`                            |
| `labelledBy`  | `aria-labelledby`（填另一个节点的 id）        |
| `describedBy` | `aria-describedby`                            |
| `live`        | `aria-live`（`polite` / `assertive` / `off`） |

节点根元素同时写 `id = node.id`；`labelledBy` / `describedBy` / `on` 的引用校验见 [accessibility.md](accessibility.md)。引用空格分隔的节点 id 必须存在，否则 `fault("tree")`。

`modal` / `tabs` / `tab` 这类有语义的 kind 会自己补关键角色（`dialog`、`tablist`、`tab`）与状态（`aria-modal`、`aria-selected`）。

## Kind：加一个组件

```ts
interface Kind {
  create(ctx: { host; node }): { el; container; parts };
  update(ctx: { host; node }, handle): void;
  mounted?(ctx: { host; node }, handle): void; // 挂到 DOM 后的幂等钩子（初始 open 模态）
  destroy?(ctx: { host; node }, handle): void; // 卸载时释放组件自己的资源
  readonly fields?: Record<string, SettingType>;
}
```

- `el` 是根元素，`container` 是子节点插进来的地方（卡片这类有内部分区的不等于根）
- `update` 每次数据变化都会被叫，要做成**幂等**的
- 想省掉样板代码用 `defineKind({ name, tag?, baseClass?, fields?, create?, update?, destroy? })`：
  自动补公共属性、settings 校验表、boolean 的 `data-*`，并提供默认的 `create`
- 字段契约在 `schema/tree/kinds.json`（核心）或 `defineKind.fields`（业务），跑 `npm run gen` 生成类型和校验表
- `defaultKinds` 是 18 个核心 kind 的注册表；`KIND_NAMES` / `KIND_FIELDS` 是生成契约（名称表与字段表）
- `applyCommon(ctx, h, baseClass)` 负责通用属性、class 与 a11y；`fallbackKind` 是未知 kind 的兜底渲染
- 基础组件包 `@nlframework/components-basic` 导出 `basicKinds`（card / item / panel / split），和 `defaultKinds` 合并后传给 Engine

## Sdk（TypeScript，低层）

```ts
const sdk = new Sdk({ newId? });
```

| 方法                                                                | 说明                                                                                         |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `sdk.button({ text })` 等                                           | 每种 kind 一个方法（含基础组件包的 card/item/panel/split），参数带类型（从 kinds.json 生成） |
| `sdk.node(kind, init)`                                              | 泛型版；settings 字段平铺写，契约外字段当场抛错                                              |
| `sdk.collection({ source, key, templates, select?, window? })`      | 数据驱动的子节点                                                                             |
| `sdk.stack(children)`                                               | 顺手把 order 排成 10、20、30                                                                 |
| `sdk.document(root, { pages?, active?, data? })`                    | 组装成可发的文档；为没写 `order` 的节点按 layout 位置补 `10 / 20 / 30…`                      |
| `sdk.windowSlice(all, { offset, viewport, itemHeight, overscan? })` | 窗口化切片                                                                                   |
| `sdk.createId()`                                                    | 和 `node()` 共用的 id 出生器                                                                 |

发消息（`connect(send)` 之后）：`install` / `replace` / `insert` / `patch` / `remove` / `move` / `data` / `activate`，每条自动带 `base = 已确认版本 + 在途条数`——同步直连和异步通道连发都不会 stale；收到 `resync` 时以引擎的版本为准。

收消息：`receive(msg)` 之后用 `onEvent` / `onFault` / `onResync` / `onGeometry` / `onViewport` 注册回调（各自返回退订函数，另有对应的 `offX`）；`version` 是引擎回执的当前版本。

断点：`BREAKPOINTS` 是 `{ md: 640, lg: 1024 }`，`breakpointOf(width)` 返回 `sm` / `md` / `lg`。CSS 媒体查询里必须写同样的字面量（自定义属性不能进媒体条件），`packages/sdk-ts/test/responsive.test.ts` 会核对两边一致。

## 高层应用层（实验）

从 `@nlframework/sdk` 一并导出，**没有文档承诺**：`apps/notes` 与 `apps/responsive` 在用，P1-06 / P1-07 / P1-08 的缺陷已修，但仍按实验层对待。

| 导出                                                                                                              | 作用                                                                                                                  | 已知问题                                                        |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `Handle`                                                                                                          | 可变子树：`add` / `insertBefore` / `remove` / `moveTo` / `set` / `on` / `bind` / `find` / `clone` / `toNode`          | `bind` 挂载后禁用；构造器收到 `layout` 会直接报错（用 `add()`） |
| `Ui` / `createUi(sdk)`                                                                                            | 句柄树 + 组件工厂 + 一次性 `mount()`；`dispose()` 解绑 resync 并停用                                                  | —                                                               |
| `defineComponent` / `ComponentRegistry` / `definePackage`                                                         | 组件定义、登记、打包                                                                                                  | 同名重复登记会抛错（P1-07）                                     |
| `App` / `createApp` / `Router` / `Outlet` / `definePage`                                                          | 壳 + 路由 + 页面加载；页面槽常驻，换页只走引擎 `activate`；`apps/notes` 是 dogfood 示例                               | —                                                               |
| `layoutComponents` / `layoutPackage`（`PageDef` / `SectionDef` / `CardDef` / `StackDef` / `GridDef` / `FormDef`） | 预置布局组件；样式在 `@nlframework/sdk/styles.css`（layout.css），类名统一 `nl-layout-*` / `nl-page*` / `nl-section*` | —                                                               |

## 主题（`@nlframework/theme`）

`ThemeController` 是 `createThemeController` 返回的类；一般直接用工厂 + `defineTheme`。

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

## 协议

外面 → 引擎：

```ts
{ t: "install", doc }
{ t: "insert", parent, node, before? }
{ t: "replace", at, node }
{ t: "move", at, parent, order?, before? }
{ t: "patch", at, set, unset? }
{ t: "remove", at }
{ t: "data", patch }
{ t: "activate", page }
{ t: "focus", at }
{ t: "scrollTo", at, x, y }
// 每条都可以带 base：我以为你停在第几版
```

引擎 → 外面：

`on` 的值可以写 `"action.x"`，也可以写 `{ action: "action.x", prevent: true, stop?: true }`：`prevent` 让宿主对原始 DOM 事件调 `preventDefault()`，`stop` 在当前处理器之后停止向祖先冒泡。事件按 target→root 依次调用所有绑定者；`dispatch` 的返回值表示沿途是否有 `prevent`。

事件名与载荷来自 `@nlframework/protocol` / `@nlframework/engine` 的 `EVENT_TYPES`、`EventPayload`、`EventType`（完整口径见 [events.md](events.md)）。event 消息在旧 `value` 之外可带 `payload`；`dispatch(nodeId, type, value?, payload?)` 可传同一结构。

`on` 中出现事件表之外的名字会产生 `fault("event")`。

```ts
{ t: "version", v }
{ t: "event", nodeId, targetId?, type, action, value?, prevent?, payload? }
{ t: "fault", code, message }
{ t: "resync", expect }
{ t: "geometry", nodeId, x, y, width, height }
{ t: "viewport", width, height, dpr, orientation }
```

`viewport` 和 `geometry` 一样是旁路消息：不推进版本、不计入 `messages`。引擎本身不看窗口，浏览器适配器用 `observeViewport(engine)` 把它接进来；服务端收到后就可以决定发哪棵树（见 [responsive.md](responsive.md)）。

类型定义只有一份：`packages/protocol/src/index.ts`（引擎与 SDK 都从这里取）。

### 错误码

| code         | 什么时候                                                                   |
| ------------ | -------------------------------------------------------------------------- |
| `kind`       | 不认识的 kind                                                              |
| `settings`   | 字段不在契约里，或类型不对                                                 |
| `collection` | 集合配置有问题（模板缺失、和 layout 同时存在）                             |
| `bind`       | 静态节点上用了 `item.` 作用域                                              |
| `move`       | 挪到自己子树里、节点/父亲不存在                                            |
| `page`       | 激活不存在的页面                                                           |
| `tree`       | 重复 id、树太深、找不到节点                                                |
| `path`       | 路径段经过 `__proto__` / `prototype` / `constructor`，或数据补丁含危险 key |
| `protocol`   | 消息体不合协议：未知消息、缺字段、字段类型不对、base 不是数字              |
| `event`      | `on` 出现事件表之外的名字，或事件处理配置不合法                            |
| `stale`      | 版本对不上（同时会发 `resync`）                                            |
| `runtime`    | 组件 create/update/destroy 抛错，或一条消息应用时意外异常                  |

`runtime` 的两种情形：组件自己抛错时**只影响那个节点**（create 失败会换成兜底元素），消息照常算应用成功、版本照常推进；异常冲出到消息级时（宿主或内部不一致），这条消息不推进版本，外面按 `base` 重发即可。

## 传输

```ts
// 引擎侧（浏览器）：收到的 JSON 交给引擎，引擎的消息原样发出去
const off = attachEngine(engine, { send, onMessage, onClose });
// 断线重连：断了就再建一条，attach 里重新接上
const link = reconnect({ create, attach, retryMs?: 800, onState? });
link.stop();

// SDK 侧（服务端）：发消息走 socket，收消息喂给 sdk.receive
attachSdk(sdk, { send, onMessage }, { reinstall: () => sdk.install(doc) });
```

`reinstall` 是自愈的关键：引擎版本对不上时会回 `resync(expect)`，SDK 收到后版本已经对齐，这时重发 `install` 就能接上。

## Python

`packages/sdk-py/src/nl_sdk/__init__.py`（按 `src` 布局的包），覆盖：`node` / `collection` / `document` / `window_slice` / 全部消息（含 focus / scrollTo）/ `receive` / `on_event` / `on_fault` / `on_resync` / `on_geometry` / `version`。

与 TS 版的差异：

- 没有 `stack`，没有 per-kind 构建器（缺口见 [status.md](status.md) 的「Python 方法覆盖」）
- `node(kind, ...)` 的 kind 是**位置参数专用**（因为 text 有个 settings 字段就叫 `kind`）
- 不校验 settings 契约：未知字段会原样进 settings（TS 版会抛错）

见 [remote.md](remote.md)。
