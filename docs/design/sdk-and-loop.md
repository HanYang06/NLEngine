# SDK 与一次交互的完整链路

SDK 负责搭树、声明绑定、复用节点并把消息发出去；数据展开、节点创建和 DOM 更新由引擎处理。SDK 不求值。相关：[engine-core.md](engine-core.md)、[update-and-fallback.md](update-and-fallback.md)、[protocol.md](../reference/protocol.md)、[sdk-api.md](../reference/sdk-api.md)。

## 最小示例（节选）

```ts
import { Engine, DomHost, bindEvents } from "@hanyang06/engine";
import { Sdk } from "@hanyang06/sdk";

const host = new DomHost();
const engine = new Engine({ host, container });
const sdk = new Sdk();

// 同进程直连；换成 WebSocket 就是远程驱动
sdk.connect((m) => engine.receive(m));
engine.onOutbound((m) => sdk.receive(m));

const page = sdk.node("column", { layout: [title, list] });
sdk.install(
  sdk.document(root, { pages: [{ id: page.id, title: "首页", route: "/" }], active: page.id, data }),
);
bindEvents(container, engine, host);

sdk.onEvent((e) => {
  if (e.action === "action.add") sdk.data({ ideas: { feed: next } });
});
```

上面省略了 `title`、`list`、`root`、`data` 的定义：`list` 的 `collection` 配上 `source`、`key`、`templates` 即可；完整示例见 `apps/notes/` 与各包 README。`order` 可以省，`document()` 会按 layout 位置补 `10 / 20 / 30…`。

## 两种调用写法

每种 kind 都有一个生成的方法，参数和 settings 带类型（由 `kinds.json` 生成）；运行时才知道 kind 时用通用写法：

```ts
sdk.button({ text: "保存", variant: "primary", on: { click: "action.save" } });
sdk.node("button", { text: "保存" });
```

两种最终都走 `node()`；settings 里多写字段会在构造时抛错。

## 边界：只声明，不求值

| 谁   | 负责                                             |
| ---- | ------------------------------------------------ |
| SDK  | 节点的形状、绑定哪条数据、列表用哪个模板、发消息 |
| 引擎 | 把数据填进节点、展开列表、分配实例 id、更新 DOM  |

如果 SDK 自己按数据把节点算好，每次数据变化都得重建整棵树，按数据展开的优势就没了。SDK 不碰 DOM，也不碰样式。

## 消息协议

入站 10 条、出站 6 条消息，形状、错误码和传输接线见 [protocol.md](../reference/protocol.md)。这里只强调版本规则：每条入站消息都可以带 `base`（发送方以为引擎停在第几版）；对不上时引擎不应用、回 `resync { expect }`，SDK 把版本对齐后由 `attachSdk` 的 `reinstall` 重发整棵树（见 [update-and-fallback.md](update-and-fallback.md)）。

## 一次点击的完整链路

1. 用户点按钮。
2. 引擎找到带 handler 的祖先，发 `{ t: "event", nodeId, action, targetId?, payload?, ... }`。
3. SDK 按 action 找到应用注册的处理函数。
4. 处理函数改数据。
5. SDK 发 `{ t: "data", patch }`。
6. 引擎只重建受影响的节点。

通常整圈只有一次数据往返，没有树往返。

## 职责边界

- 低层 `Sdk` 不持有一棵自己的树：构造一次树，之后只发数据。
- 高层 `Handle` / `Ui` / `App` / `Router` 持有可变树，属于实验层；接口和已知问题见 [sdk-api.md](../reference/sdk-api.md) 的“高层应用层（实验）”。
- 两层都只通过消息与引擎交互；DOM 只存在于浏览器端引擎实现里。
