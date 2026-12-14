# @hanyang06/protocol

NLFramework 的树格式与消息协议类型：只含 TypeScript 类型，没有运行时逻辑。

```bash
npm i @hanyang06/protocol
```

```ts
import type { TreeDocument, InboundMessage, OutboundMessage } from "@hanyang06/protocol";
```

`@hanyang06/engine` 与 `@hanyang06/sdk` 共用这一份定义。协议说明见仓库 `docs/reference/protocol.md`。
