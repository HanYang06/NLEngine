# 远程驱动：SDK 在服务端，引擎在浏览器

消息全是 JSON，所以两边跑在哪无所谓。仓库里有一个能跑的样例：`npm run remote`。

## 结构

```
Node 进程                          浏览器
┌─────────────────────┐            ┌──────────────────────┐
│ SDK 造树、算数据      │  WebSocket │ Engine 只认消息        │
│ ws.send(JSON)  ─────┼───────────▶│ engine.receive(msg)   │
│ ws.on(message) ◀────┼────────────│ engine.onOutbound ... │
└─────────────────────┘            └──────────────────────┘
```

浏览器那一头只有十来行：

```js
const engine = new Engine({ host: new DomHost(), container });
const ws = new WebSocket("ws://" + location.host + "/ws");
ws.onmessage = (ev) => engine.receive(JSON.parse(ev.data));
engine.onOutbound((m) => ws.send(JSON.stringify(m)));
```

**没有业务逻辑，也没有树。** 所有结构都在服务端。

## 服务端那一头

```js
const sdk = new Sdk();
sdk.connect((m) => ws.send(JSON.stringify(m)));
ws.on("message", (raw) => sdk.receive(JSON.parse(String(raw))));

sdk.onEvent((e) => {
  if (e.action === "action.add") sdk.data({ ideas: { feed: [...items] } });
});

sdk.install(doc); // 树只发一次，之后只发数据
```

## 验证过的

`npm run verify:remote`（Edge 无头）：

```
PASS 服务端发的树在浏览器里渲染出来   items=5
PASS 点击回到服务端，再发数据回来     5 -> 6
PASS 服务端清空数据，浏览器跟着空     items=0
PASS 全程无 JS 报错
```

## 换语言要改什么

只改服务端那份 `sdk`：把消息按同样的 JSON 形状发出去就行。协议在
`packages/engine/src/protocol.ts`（引擎侧）和 `packages/sdk-ts/src/index.ts`（SDK 侧）里各有一份结构定义。

Python 版最少要实现：

- 造节点（发 id、排 order）
- 发 `install` / `data` / `patch` / `activate`
- 收 `event` / `fault` / `version` / `geometry` / `resync`

就这些。没有函数、没有回调、没有序列化不了的类型。
