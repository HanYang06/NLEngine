# 远程驱动：服务端 SDK 与浏览器引擎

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

样例服务端已经用 `attachSdk` 处理 `resync`：引擎版本对不上时按它的 `expect` 重发整棵树；浏览器那头的 `reconnect` 负责断线重试。`verify:remote` 里有一条「杀掉服务端再拉起」的检查。

## 换语言要改什么

只改服务端那份 `sdk`：把消息按同样的 JSON 形状发出去就行。协议类型只有一份：
`packages/protocol/src/index.ts`，引擎和 SDK 都从这里取；Python 版是手写镜像。

Python 版最少要实现：

- 造节点（发 id、排 order）
- 发 `install` / `data` / `patch` / `activate`
- 收 `event` / `fault` / `version` / `geometry` / `resync`

就这些。没有函数、没有回调、没有序列化不了的类型。

## 仓库里的 Python SDK

`packages/sdk-py/src/nl_sdk/` 是同一套东西的 Python 版（方法覆盖与差异见 [sdk-api.md](../reference/sdk-api.md#python)）；`uv sync` 或 `PYTHONPATH=packages/sdk-py/src` 都能导入：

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

注意一处语言差异：`node(kind, ...)` 的第一个参数是**位置参数专用**，因为 `text` 这个 kind 自己有一个叫 `kind` 的 settings 字段（标题/正文样式）。

跨语言验证（`npm run verify:py`）跑的是：Python 造树 → JSON → JS 引擎渲染 → 用 Python 给的 id 发 patch。

```
PASS Python 造出的文档符合 schema 形状
PASS Python 造的树在引擎里渲染出来
PASS 集合按 Python 给的数据展开
PASS 文字对得上
PASS 窗口切片规则两边一致  py=20/10 ts=20/10
PASS Python 的节点 id 能用来 patch
```

**两边窗口切片的规则是逐字对齐的**，有对照测试——不然两边算法一漂移，窗口化就会错位。
