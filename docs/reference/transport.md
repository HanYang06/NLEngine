# 传输适配器与协议分层

> 状态：已落地（GitHub #42）。协议与传输是两层：消息形状和版本归协议，搬文本的会话/连接归适配器。

## 协议不是 WebSocket

[`packages/protocol/src/index.ts`](../../packages/protocol/src/index.ts) 只定义 JSON 消息形状（入站 `install` / `data` / `patch` 等，出站 `version` / `event` / `fault` / `resync` / `geometry` / `viewport`），见 [protocol.md](protocol.md)。它不绑定任何网络库。WebSocket、SSE + POST 或测试里的内存 socket 都只是传输实现；换传输不改变协议形状。

## 接线契约

`attachEngine` / `attachSdk` 把传输文本帧和协议接线分开：

```ts
// 引擎侧（浏览器）：onMessage 收到 JSON 文本 -> engine.receive；engine.onOutbound -> socket.send(JSON 文本)
const off = attachEngine(engine, socket);
// 断了就再建一条；stop 会 detach 并调用 socket.close?()
const link = reconnect({ create, attach, retryMs?: 800, onState? });
link.stop();

// SDK 侧（服务端）：sdk.connect -> socket.send(JSON 文本)；socket.onMessage -> sdk.receive；resync -> reinstall
attachSdk(sdk, socket, { reinstall: () => sdk.install(doc) });
```

```ts
interface TransportSocket {
  send(data: string): void; // 同步接管一段 JSON 文本；不等于网络已发送
  onMessage(cb: (data: string) => void): void;
  onClose(cb: () => void): void;
  close?(): void; // 可选、幂等的资源释放；reconnect.stop() 会调用
}
```

适配器负责：会话/鉴权/连接建立、帧顺序、重连入口、发送队列、失败检测与 `onClose` 信号、文本边界（只发/收字符串，不拆改 JSON）。`attachEngine` / `attachSdk` 负责 JSON 解析、版本与 resync/fault 的协议语义，适配器不解析协议字段。

当前的 `send` 是同步 `void`：没有 Promise 结果、错误明细或背压信号。网络发送是异步的适配器必须自己维持顺序队列；不可恢复的失败通过 `onClose` 交给 `reconnect`，重连后由 `resync` + `reinstall` 自愈。若将来要把异步发送、背压或关闭结果纳入公共契约，应作为独立 API 变更讨论。`close?()` 是本次唯一增量：不要求所有传输实现，`reconnect.stop()` 会对支持者调用一次。

## 方向约束

`event` 只从 Engine 发往外面；外面发给 Engine 的只能是入站消息形状（`data` / `patch` / `install` / `focus` / `scrollTo` 等）。服务端收到 `geometry` / `viewport` / `event` 后要更新界面，应发送 `data` 或 `patch` 等合法入站消息，不能把 `event` 原样回灌给引擎（会得到 `protocol` fault）。`npm run verify:remote-sse` 的 geometry 路径就是收到后 `sdk.data({ geo: ... })`，由树上的 bind 更新文本。

## 参考实现与验证

- **WebSocket**：`apps/remote` 的 `server.mjs` / `client.js`；`npm run verify:remote` 覆盖 install、data、event、viewport 与断线重连/resync。
- **SSE + fetch POST**：`apps/remote-sse`。服务端 `GET /events` 开 SSE 并下发随机 session cookie，`POST /messages` 用同一 cookie 把文本交给该会话的 `Sdk.receive`。浏览器适配器 `sse-post.js` 用 `EventSource` 收、按调用顺序串行 `fetch POST` 发；SSE 出错或 POST 非 2xx 时关闭通道并触发 `onClose`，`close()` 幂等关闭 EventSource。`npm run verify:remote-sse` 在真浏览器覆盖 install、data、event（点击）、geometry（滚动节点）、viewport（含 resize）、断线重连与 resync。
- 两种适配器都只搬字符串；协议版本/重发/JSON 解析仍在 `attachEngine` / `attachSdk` 与 Engine/SDK 里。SSE 示例不是生产级服务：未实现鉴权、请求大小限制、心跳/代理超时与多实例会话存储；这些属于部署传输层，不是协议。

相关：[protocol.md](protocol.md)、[remote.md](../design/remote.md)、[apps/remote-sse/README.md](../../apps/remote-sse/README.md)。
