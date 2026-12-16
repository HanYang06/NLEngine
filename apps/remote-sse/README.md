# SSE + POST 远程驱动示例

这是非 WebSocket 的传输样例：Node 里的 SDK 通过 **服务端单向 SSE** 把消息推给浏览器，浏览器用 **fetch POST** 把引擎消息发回 Node。协议消息的 JSON 形状不变；传输层只搬文本，`attachSdk` / `attachEngine` 负责解析与协议语义。

## 跑

```bash
npm run build
npm run remote:sse           # http://127.0.0.1:5183/
npm run verify:remote-sse
```

## 组成

- `sse-post.js`：浏览器端 `TransportSocket` 适配器。`EventSource` 收、`fetch POST` 发；发送按调用顺序串行排队；SSE 或 POST 失败触发 `onClose`；`close()` 幂等释放 EventSource。
- `server.mjs`：Node http 服务。`GET /events` 开 SSE 并下发 session cookie；`POST /messages` 用同一个 cookie 把文本交给会话的 `Sdk.receive`；静态文件照常从仓库根目录提供。
- `client.js`：只负责接线，使用 `attachEngine`、`reconnect`、`observeViewport`、`observeResize`。

## 重连与 resync

SSE 连接出错时适配器关闭 EventSource 并通知 `onClose`。`reconnect` 用 `retryMs` 新建事件流（新 session cookie），旧会话的 POST 返回 410。新会话重新 `sdk.install` 时版本对不上，引擎发 `resync(expect)`，`attachSdk` 的 `reinstall` 重发整棵树完成自愈；`window.__sseDebug.resyncs` 记录浏览器看到的 resync 次数。

这是参考适配器，不是新的协议或状态层；生产环境还应补请求大小限制、鉴权、心跳/代理超时等传输侧事项。
