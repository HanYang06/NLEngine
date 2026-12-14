# @nl/components-basic

NLFramework 的基础组件：`card` / `item` / `panel` / `split`。

```bash
npm i @nl/components-basic @nl/engine
```

```ts
import { Engine, DomHost } from "@nl/engine";
import { basicKinds } from "@nl/components-basic";
import "@nl/components-basic/styles.css";

const engine = new Engine({ host: new DomHost(), container, kinds: basicKinds });
```

每个组件的字段以 `schema/tree/kinds.json` 为准。
