# @nlframework/protocol

NLFramework 的树格式与消息协议类型：只含 TypeScript 类型，没有运行时逻辑。

```bash
npm i @nlframework/protocol
```

```ts
import type { TreeDocument, InboundMessage, OutboundMessage } from "@nlframework/protocol";
```

`@nlframework/engine` 与 `@nlframework/sdk` 共用这一份定义。协议说明见仓库 `docs/api.md`。
