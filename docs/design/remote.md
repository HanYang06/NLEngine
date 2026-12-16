# 远程驱动：服务端 SDK 与浏览器引擎

消息全是 JSON，所以 SDK 和引擎可以在不同进程里。传输只是搬 JSON 文本的适配器：WebSocket 是其中一个样例，SSE + POST 是另一条可运行路径；协议消息形状不因传输改变。相关：[protocol.md](../reference/protocol.md)、[transport.md](../reference/transport.md)、[sdk-and-loop.md](sdk-and-loop.md)、[sdk-api.md](../reference/sdk-api.md)。

## 结构

```
Node 进程                          浏览器
┌─────────────────────┐            ┌──────────────────────┐
│ SDK 造树、算数据      │ 文本通道*  │ Engine 只认消息        │
│ ws.send(JSON)  ─────┼───────────▶│ engine.receive(msg)   │
│ ws.on(message) ◀────┼────────────│ engine.onOutbound ... │
└─────────────────────┘            └──────────────────────┘
```

下面用 WebSocket 演示接线；它只是传输适配器之一，同一条协议消息也可以走 SSE + POST（`apps/remote-sse`）：

```js
const engine = new Engine({ host: new DomHost(), container });
const ws = new WebSocket("ws://" + location.host + "/ws");
ws.onmessage = (ev) => engine.receive(JSON.parse(ev.data));
engine.onOutbound((m) => ws.send(JSON.stringify(m)));
```

## 服务端

```js
const sdk = new Sdk();
sdk.connect((m) => ws.send(JSON.stringify(m)));
ws.on("message", (raw) => sdk.receive(JSON.parse(String(raw))));

sdk.onEvent((e) => {
  if (e.action === "action.add") sdk.data({ ideas: { feed: [...items] } });
});

sdk.install(doc); // 树只发一次，之后主要发数据
```

浏览器端没有业务逻辑，也不持有树数据；所有结构都在服务端。

## 传输实现

- **WebSocket**：`apps/remote`，`npm run verify:remote`。
- **SSE + POST**：`apps/remote-sse`，`npm run verify:remote-sse`。`GET /events` 是服务端单向推送，浏览器用 `fetch POST /messages` 回传；`sse-post.js` 只搬文本、串行排队、失败触发 `onClose` 并支持 `close()`。会话用随机 cookie 关联；重连会开新会话，版本对不上仍由 `resync` + `attachSdk` 的 `reinstall` 自愈。

适配器职责与 `TransportSocket` 契约见 [transport.md](../reference/transport.md)。

## 重连与 resync

样例服务端用 `attachSdk` 接通道：收到引擎的 `resync` 时调用 `reinstall` 重发整棵树。浏览器端用 `reconnect` 负责断线重连。`attachSdk` 的 `reinstall` 选项就是为这个用的（见 [protocol.md](../reference/protocol.md)）。`npm run verify:remote` 与 `npm run verify:remote-sse` 都包含“杀掉服务端再拉起”的检查；SSE 路径还验证 viewport resize、geometry 经 POST 回服务端并用 data 更新树。

## 验证范围

`npm run verify:remote`（WebSocket）验证：服务端发的树能渲染；点击事件回到服务端后再发数据回来；服务端清空数据后浏览器跟着变空；断线重连后重新发树。`npm run verify:remote-sse` 另外覆盖 install、data、event、geometry、viewport 与 resync。

## 换语言

换语言只改服务端那份 SDK，按协议的 JSON 形状收发消息。类型定义源是 `packages/protocol/src/index.ts`；Python 版是手写镜像。

一个语言版本至少要能做到：构造节点（分配 id、排 order）；发 `install` / `data` / `patch` / `activate` / `focus` / `scrollTo`；收 `event` / `fault` / `version` / `geometry` / `resync`。

## 仓库里的 Python SDK

`packages/sdk-py/src/nl_sdk/` 是同一套协议的 Python 版，覆盖范围和差异见 [sdk-api.md](../reference/sdk-api.md#python)。用 `uv sync` 或 `PYTHONPATH=packages/sdk-py/src` 导入：

```python
from nl_sdk import Sdk

sdk = Sdk()
card = sdk.node("item", order=0, bind={"title": "item.title", "meta": "item.meta"})
feed = sdk.node("list", order=10, collection=sdk.collection(
    source="ideas.feed", key="id", templates={"item": card},
))
doc = sdk.document(sdk.node("app", layout=[feed]), data={"ideas": {"feed": items}})
send(sdk.install(doc))
```

`node(kind, ...)` 的第一个参数是位置参数专用，因为 `text` 这个 kind 自己有一个叫 `kind` 的 settings 字段。

跨语言验证 `npm run verify:py`：Python 造树 → JSON → JS 引擎渲染 → 用 Python 给的 id 发 patch；窗口切片规则两边用同一组对照数据核对。
