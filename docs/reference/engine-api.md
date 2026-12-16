# Engine、Host 与 Kind API

应用用 `Engine` 驱动树；换渲染目标要实现 `Host`；加组件要实现 `Kind`。相关：[slot.md](slot.md)、[kinds.md](kinds.md)、[events.md](events.md)、[accessibility.md](accessibility.md)。设计取舍见 [engine-core.md](../design/engine-core.md) 与 [update-and-fallback.md](../design/update-and-fallback.md)。

入口：[api.md](api.md)。

## Engine

```ts
new Engine({
  host,                 // 输出端口（浏览器用 DomHost）
  container,            // 挂载点
  kinds?,               // 额外的业务组件，和内置的合并
  newId?,               // id 出生器：默认 16 位十六进制随机，测试可注入
  onEvent?,             // 事件回调（也可以走协议）
  onFault?,             // 出错回调
  maxParked?,           // 换下来的页面最多留几个，默认 5
  maxDepth?,            // 树的最大深度，默认 10000（迭代实现，不用于防爆栈）
});
```

### 更新与结构

| 方法                                             | 语义                                                                                           |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| `install(doc)`                                   | 整棵树。冷启动、重连、状态未知时用；先卸载旧树（调用各组件的 `destroy`）再装新树。             |
| `installChunked(doc, { chunkSize?, schedule? })` | 同 `install`，但每 `chunkSize`（默认 500）个节点让出一次主线程；返回 `Promise<void>`。         |
| `replace(at, node)`                              | 让 `at` 这棵子树等价于 `node`；`at` 自己的元素保留，kind 变了才重建；`node.id` 必须等于 `at`。 |
| `patch(at, set, unset?)`                         | 只改节点自己，路径写法 `"settings.text"`；值没变就什么都不做。                                 |
| `applyData(patch)`                               | 只发数据（RFC 7386 merge patch），引擎自己找归属节点重算。                                     |
| `remove(at)`                                     | 删子树；删到当前页会把页面状态一起清掉。                                                       |
| `insert(parent, node, before?)`                  | 在父节点下插入一棵新子树；指定 `before` 时插在它前面并重排兄弟 `order`。                       |
| `move(at, parent, order?, before?)`              | 换父亲；不能挪进自己的子树。                                                                   |
| `focus(at)` / `scrollTo(at, x, y)`               | 聚焦或滚动目标节点；复合 kind 的 focus 目标由组件提供。                                        |

`order` 只决定兄弟顺序：重复或缺失都不报错，最终按 layout 位置兜底（稳定排序）；要显式排序就写 10 / 20 / 30。

`patch` 只允许写 `settings.*`（顶层已声明字段）、`slot`、`a11y`、`class`、`title`、`hidden`、`dir`、`on`；`id`、`kind`、`layout`、`collection`、`bind`、`order` 是结构字段，分别走 replace / insert / move 等结构消息。settings 的类型与结构会一起校验。

### 页面

页面子树是 root tree 里的节点，并在文档的 `pages` 中声明；`active` 指定当前页。未激活的页面不建 DOM，第一次切过去才挂；切走时把元素摘下来留着。

| 成员               | 说明                                                                                |
| ------------------ | ----------------------------------------------------------------------------------- |
| `activate(pageId)` | 换页：当前页摘下来收着（不销毁），目标页挂上；没在 `pages` 声明会 `fault("page")`。 |
| `currentPage`      | 当前页面 id，没有就是 `null`。                                                      |

切走时记住焦点在哪，以及声明了 `slot.scroll` 的容器滚到哪；切回来恢复。收起来的页面超过 `maxParked` 会真销毁。

### 其它成员

| 成员                                       | 说明                                                                                                              |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `receive(msg)`                             | 收一条协议消息；带 `base` 时会校验版本。                                                                          |
| `onOutbound(cb)`                           | 订阅引擎发出去的消息，返回取消订阅的函数。                                                                        |
| `version`                                  | 当前版本号；应用一条消息 +1（`install` 后为 1）。                                                                 |
| `stats`                                    | 最近一次更新实际动了几个节点：`{ created, patched, removed }`。                                                   |
| `node(id)`                                 | 按 id 拿节点数据。                                                                                                |
| `dispatch(nodeId, type, value?, payload?)` | 手动触发事件。目标节点是 `tab` kind 或 `a11y.role="tab"` 时，方向键 / Home / End 由引擎做焦点漫游并触发 `click`。 |
| `reportGeometry(id)`                       | 把某个节点的滚动位置和尺寸报出去。                                                                                |
| `reportAllGeometry()`                      | 所有滚动节点重报一遍（窗口尺寸变化时用）。                                                                        |
| `reportViewport({ width, height, dpr? })`  | 视口尺寸报给外面（`{ t: "viewport" }`）。和几何一样是旁路消息：不推进版本、不计入 `messages`。                    |
| `store`                                    | 平表 `id → 记录`，调试用。                                                                                        |
| `counters`                                 | 累计计数：`messages` / `faults` / `resyncs` / `byCode`；回退率 = `resyncs / messages`。                           |

### slot

`slot` 承载节点级布局覆盖：尺寸、间距、flex / grid 排布、定位。完整字段表和 CSS 对应关系见 [slot.md](slot.md)；响应式口径见 [responsive.md](responsive.md)。

## Host：换一个渲染目标要实现什么

```ts
interface Host {
  create(tag): El;
  setText(el, text): void;
  setAttr(el, name, value | null): void;   // null = 移除
  setClass(el, value | null): void;
  setVar(el, name, value | null): void;    // CSS 自定义属性
  setStyle?(el, name, value | null): void; // 元素级 CSS 属性（slot 覆盖默认用）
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
bindEvents(root, engine, host?);             // 事件委托；host 用于 compositionstart/end 标记
const stop = observeResize(root, engine);    // 容器尺寸变化时 reportAllGeometry；返回取消函数
const stopViewport = observeViewport(engine); // window / visualViewport 变化 → reportViewport
const vp = readViewport();                    // { width, height, dpr }
```

不传 `host` 时输入法保护不会生效；应用应按 `bindEvents(container, engine, host)` 接线。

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

- `el` 是根元素，`container` 是子节点插进来的地方（卡片这类有内部分区的元素，两者不同）。
- `update` 每次数据变化都会被调用，要写成幂等的。
- 省样板代码用 `defineKind({ name, tag?, baseClass?, fields?, create?, update?, destroy? })`：自动补公共属性、settings 校验表、boolean 的 `data-*`，并给默认的 `create`。
- 字段契约在 `schema/tree/kinds.json`（核心）或 `defineKind.fields`（业务）；改完跑 `npm run gen` 生成类型和校验表。
- `defaultKinds` 是 18 个核心 kind 的注册表；`KIND_NAMES` / `KIND_FIELDS` 是生成契约（名称表与字段表）。
- `applyCommon(ctx, h, baseClass)` 负责通用属性、class 与 a11y；`fallbackKind` 是未知 kind 的兜底渲染。
- 基础组件包 `@hanyang06/components-basic` 导出 `basicKinds`（card / item / panel / split / table / date / popover / drawer / toast / skeleton），和 `defaultKinds` 合并后传给 Engine。

加组件的完整步骤见 [kinds.md](kinds.md)；无障碍字段见 [accessibility.md](accessibility.md)。
