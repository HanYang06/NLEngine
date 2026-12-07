# API 参考

按"谁在用"分：应用直接碰的是 `Engine`；要换渲染目标才碰 `Host`；要加组件才碰 `Kind`；发数据的那一半是 `Sdk`。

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
  maxDepth?,            // 树的最大深度，默认 1000
});
```

### 四种更新

| 方法                       | 语义                                                                  |
| -------------------------- | --------------------------------------------------------------------- |
| `install(doc)`             | 整棵树。冷启动、重连、状态未知时用                                    |
| `replace(at, node)`        | 让 `at` 这棵子树等价于 node；**`at` 自己的元素保留**，kind 变了才重建 |
| `patch(at, set, unset?)`   | 只改节点自己，路径写法 `"settings.text"`；值没变就什么都不做          |
| `applyData(patch)`         | 只发数据（RFC 7386 merge patch），引擎自己找归属节点重算              |
| `remove(at)`               | 删子树；删到当前页会把页面状态一起清掉                                |
| `move(at, parent, order?)` | 换父亲；不能挪进自己的子树                                            |

### 页面

| 方法               | 说明                                     |
| ------------------ | ---------------------------------------- |
| `activate(pageId)` | 换页：旧的摘下来收着（不销毁），新的挂上 |
| `currentPage`      | 当前页面 id，没有就是 `null`             |

切走时会记住**焦点在哪、声明了 `slot.scroll` 的容器滚到哪**，切回来还回去。

### 其它

| 成员                             | 说明                                                          |
| -------------------------------- | ------------------------------------------------------------- |
| `receive(msg)`                   | 收一条协议消息（见下），带 `base` 时会校验版本                |
| `onOutbound(cb)`                 | 订阅引擎发出去的消息，返回取消订阅的函数                      |
| `version`                        | 当前版本号，每应用一条消息 +1                                 |
| `stats`                          | 最近一次更新实际动了几个节点：`{ created, patched, removed }` |
| `node(id)`                       | 按 id 拿节点数据                                              |
| `dispatch(nodeId, type, value?)` | 手动触发一个事件（宿主做事件委托时用）                        |
| `reportGeometry(id)`             | 把某个节点的滚动位置和尺寸报出去                              |
| `reportAllGeometry()`            | 所有滚动节点重报一遍（窗口尺寸变化时用）                      |
| `store`                          | 平表 `id → 记录`，调试用                                      |

## Host：换一个渲染目标要实现什么

```ts
interface Host {
  create(tag): El;
  setText(el, text): void;
  setAttr(el, name, value | null): void;   // null = 移除
  setClass(el, value | null): void;
  setVar(el, name, value | null): void;    // CSS 自定义属性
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
  size?(el): { width, height };            // 几何回流
  scrollOf?(el): { x, y };
  setScroll?(el, x, y): void;
  activeElement?(): El | null;             // 换页保焦点
  focus?(el): void;
}
```

浏览器实现见 `packages/engine/src/host-dom.ts`，测试用的假宿主见 `packages/engine/test/fake-host.ts`。

## Kind：加一个组件

```ts
interface Kind {
  create(ctx: { host; node }): { el; container; parts };
  update(ctx: { host; node }, handle): void;
}
```

- `el` 是根元素，`container` 是子节点插进来的地方（卡片这类有内部分区的不等于根）
- `update` 每次数据变化都会被叫，要做成**幂等**的
- 字段契约在 `schema/tree/kinds.json`，跑 `npm run gen` 生成类型和校验表

## Sdk（TypeScript）

```ts
const sdk = new Sdk({ newId? });
```

### 造树

| 方法                                                                | 说明                                                 |
| ------------------------------------------------------------------- | ---------------------------------------------------- |
| `sdk.button({ text })` 等                                           | 每种 kind 一个方法，参数带类型（从 kinds.json 生成） |
| `sdk.node(kind, init)`                                              | 泛型版，运行时才知道 kind 时用                       |
| `sdk.collection({ source, key, templates, select?, window? })`      | 数据驱动的子节点                                     |
| `sdk.stack(children)`                                               | 顺手把 order 排成 10、20、30                         |
| `sdk.document(root, { pages?, active?, data? })`                    | 组装成可发的文档                                     |
| `sdk.windowSlice(all, { offset, viewport, itemHeight, overscan? })` | 窗口化切片                                           |

### 发消息

`connect(send)` 之后：`install(doc)` / `replace(at, node)` / `patch(at, set, unset?)` / `remove(at)` / `data(patch)` / `activate(page)`。

### 收消息

`receive(msg)` 把引擎推回来的喂进去，然后：

```ts
sdk.onEvent(({ nodeId, action, value }) => {});
sdk.onFault((code, message) => {});
sdk.onResync((expect) => {});
sdk.onGeometry(({ nodeId, x, y, width, height }) => {});
```

## 协议

外面 → 引擎：

```ts
{ t: "install", doc }
{ t: "replace", at, node }
{ t: "patch", at, set, unset? }
{ t: "remove", at }
{ t: "move", at, parent, order? }
{ t: "data", patch }
{ t: "activate", page }
// 每条都可以带 base：我以为你停在第几版
```

引擎 → 外面：

```ts
{ t: "version", v }
{ t: "event", nodeId, action, value? }
{ t: "fault", code, message }
{ t: "resync", expect }
{ t: "geometry", nodeId, x, y, width, height }
```

### 错误码

| code            | 什么时候                                       |
| --------------- | ---------------------------------------------- |
| `kind`          | 不认识的 kind                                  |
| `settings`      | 字段不在契约里，或类型不对                     |
| `collection`    | 集合配置有问题（模板缺失、和 layout 同时存在） |
| `bind`          | 静态节点上用了 `item.` 作用域                  |
| `move`          | 挪到自己子树里、节点/父亲不存在                |
| `page`          | 激活不存在的页面                               |
| `tree`          | 重复 id、树太深、找不到节点                    |
| `unimplemented` | 声明了但引擎还没做                             |
| `stale`         | 版本对不上（同时会发 `resync`）                |

## Python

`packages/sdk-py/nl_sdk.py`，同名方法都有；差异只有一个：`node(kind, ...)` 的第一个参数是位置参数专用（因为 text 有个 settings 字段就叫 `kind`）。见 [remote.md](remote.md)。
