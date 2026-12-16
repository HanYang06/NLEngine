# @hanyang06/components-basic

NLFramework 的基础组件：`card` / `item` / `panel` / `split` / `table` / `date` / `popover` / `drawer` / `toast` / `skeleton`。

`table` / `date` / `popover` / `drawer` / `toast` / `skeleton` 是第二批：表格与日期是数据/表单件，popover 基于原生 details/summary，drawer 打开时复用宿主的模态焦点陷阱，toast 默认是 `role=status` 的实时区，skeleton 默认装饰隐藏。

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
