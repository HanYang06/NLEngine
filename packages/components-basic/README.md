# @nlframework/components-basic

NLFramework 的基础组件：`card` / `item` / `panel` / `split`。

```bash
npm i @nlframework/components-basic @nlframework/engine
```

```ts
import { Engine, DomHost } from "@nlframework/engine";
import { basicKinds } from "@nlframework/components-basic";
import "@nlframework/components-basic/styles.css";

const engine = new Engine({ host: new DomHost(), container, kinds: basicKinds });
```

每个组件的字段以 `schema/tree/kinds.json` 为准。
