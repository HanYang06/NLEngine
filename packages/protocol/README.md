# @nl/protocol

NLFramework 的树格式与消息协议类型：只含 TypeScript 类型，没有运行时逻辑。

```bash
npm i @nl/protocol
```

```ts
import type { TreeDocument, InboundMessage, OutboundMessage } from "@nl/protocol";
```

`@nl/engine` 与 `@nl/sdk` 共用这一份定义。协议说明见仓库 `docs/api.md`。
