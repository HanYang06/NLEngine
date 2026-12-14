# @nlframework/engine

NLFramework 的运行时核心：把一棵可序列化的树变成实时 DOM。引擎负责节点身份、更新语义、集合、换页、事件与 fault；运行时零第三方依赖。

## 装

```bash
npm i @nlframework/engine @nlframework/protocol
```

## 用

```ts
import { Engine, DomHost, bindEvents, observeResize } from "@nlframework/engine";
import "@nlframework/engine/styles.css";

const host = new DomHost();
const container = document.getElementById("app")!;
const engine = new Engine({ host, container });
// 接上 SDK 或任意符合协议的消息源：engine.receive(msg)
bindEvents(container, engine, host);
observeResize(container, engine);
```

内置的 kind 契约、Host 端口、协议、事件名表与错误码见仓库 `docs/`：`api.md`、`kinds.md`、`events.md`、`responsive.md`。
