# 协议、错误码与传输

协议类型、事件名和消息形状只在 `packages/protocol/src/index.ts` 定义；引擎与 SDK 都从这里取。事件语义见 [events.md](events.md)。相关：[engine-api.md](engine-api.md)、[sdk-api.md](sdk-api.md)。

入口：[api.md](api.md)。

## 入站消息（外面 → 引擎）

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
// 每条都可以带 base：发送方以为引擎停在第几版
```

`on` 的值可以写 `"action.x"`，也可以写 `{ action: "action.x", prevent: true, stop?: true }`：`prevent` 让宿主对原始 DOM 事件调 `preventDefault()`，`stop` 在当前处理器之后停止向祖先冒泡。除 `mouseenter` / `mouseleave` / `pointerenter` / `pointerleave` 只调用目标节点自身 handler 外，事件按 target→root 依次调用所有绑定者；`Node.on` 与 `SdkNode.on` 在 TS 里是 `Partial<Record<EventType, NodeAction>>`，未知事件名编译期报错（运行时仍记 `fault("event")`）；`dispatch` 的返回值表示沿途是否有 `prevent`。`on` 中出现事件表之外的名字会产生 `fault("event")`。

事件名与载荷来自 `EVENT_TYPES`、`EventPayload`、`EventType`（完整口径见 [events.md](events.md)）；`event` 消息在旧的字符串 `value` 之外可带结构化 `payload`。集合条目里的节点触发事件时，顶层还会带 `collectionId` 与 `itemKey`（见 [events.md](events.md)）。

## 出站消息（引擎 → 外面）

```ts
{ t: "version", v }
{ t: "event", nodeId, targetId?, collectionId?, itemKey?, type, action, value?, prevent?, payload? }
{ t: "fault", code, message }
{ t: "resync", expect }
{ t: "geometry", nodeId, x, y, width, height }
{ t: "viewport", width, height, dpr, orientation }
```

`viewport` 与 `geometry` 一样是旁路消息：不推进版本、不计入 `messages`。引擎本身不看窗口，浏览器适配器用 `observeViewport(engine)` 把它接进来；服务端收到后可以决定发哪棵树（见 [responsive.md](responsive.md)）。

## 错误码

| code         | 什么时候                                                                   |
| ------------ | -------------------------------------------------------------------------- |
| `kind`       | 不认识的 kind                                                              |
| `settings`   | 字段不在契约里，或类型不对                                                 |
| `collection` | 集合配置有问题（模板缺失、和 layout 同时存在等）                           |
| `bind`       | 静态节点上用了 `item.` 作用域                                              |
| `move`       | 挪到自己子树里、节点或父亲不存在                                           |
| `page`       | 激活不存在的页面                                                           |
| `tree`       | 重复 id、树太深、找不到节点                                                |
| `path`       | 路径段经过 `__proto__` / `prototype` / `constructor`，或数据补丁含危险 key |
| `protocol`   | 消息体不合协议：未知消息、缺字段、字段类型不对、base 不是数字              |
| `event`      | `on` 出现事件表之外的名字，或事件处理配置不合法                            |
| `stale`      | 版本对不上（同时会发 `resync`）                                            |
| `runtime`    | 组件 create / update / destroy 抛错，或一条消息应用时意外异常              |

`runtime` 分两种：组件自己抛错时只影响那个节点（create 失败会换成兜底元素），消息照常算应用成功、版本照常推进；异常冲出到消息级时（宿主或内部不一致），这条消息不推进版本，外面按 `base` 重发即可。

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
