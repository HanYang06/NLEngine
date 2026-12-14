# @hanyang06/components-basic

NLFramework 的基础组件：`card` / `item` / `panel` / `split`。

```bash
npm i @hanyang06/components-basic @hanyang06/engine
```

```ts
import { Engine, DomHost } from "@hanyang06/engine";
import { basicKinds } from "@hanyang06/components-basic";
import "@hanyang06/components-basic/styles.css";

const engine = new Engine({ host: new DomHost(), container, kinds: basicKinds });
```

每个组件的字段以 `schema/tree/kinds.json` 为准。
