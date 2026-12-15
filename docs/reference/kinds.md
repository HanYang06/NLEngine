# 组件（kind）：分层、契约与扩展

## 分层

| 层                 | 包                          | 组件                                                                                                                                                                                  |
| ------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 核心（引擎自带）   | `packages/engine`           | 结构件 `app` `column` `row` `grid` `list`；内容件 `text` `button` `input` `textarea` `checkbox` `select` `image` `link` `radio` `spinner`；浮层 `modal`；导航件 `tabs` `tab` —— 18 个 |
| 基础（可选组件包） | `packages/components-basic` | `card` `item` `panel` `split` `table` `date` `popover` `drawer` `toast` `skeleton` —— 10 个                                                                                           |

核心只带「把树摆出来」所必需的那一层：容器、文字、按钮、输入框。
有业务味道的（卡片、列表条目、面板、分栏）搬到 `@hanyang06/components-basic`，应用不需要就不装。

`image` / `link` 是不可再拆的叶子内容件，`radio` 是表单语义，`spinner` 是状态反馈——这些没有替代品，所以留在 core。表格、日期、浮层定位这类组合件不进 core，放在基础组件包。

历史上 `kinds.json` 里有过 25 个 kind（audio / waveform / hotkey / tile …），那是从隔壁项目复制来的界面，不是这个引擎该决定的东西，已经删掉。

## 契约来源

```
schema/tree/kinds.json
  ├─ core   十八个核心组件（引擎实现）
  └─ basic  十个基础组件（@hanyang06/components-basic 实现）
        │  npm run gen
        ├──► packages/engine/src/generated/kinds.ts             core 名单 + 字段 + 校验表
        ├──► packages/sdk-ts/src/generated/kinds.ts             core + basic（SDK 两边都能造）
        ├──► packages/sdk-ts/src/generated/builders.ts          全部 kind 的带类型方法
        ├──► packages/components-basic/src/generated/kinds.ts   basic 的字段契约
        └──► packages/sdk-py/src/nl_sdk/_builders.py             Python 的 per-kind 构建器
```

基础组件的 `defineKind` 直接用生成的表，不再手写第二份：

```ts
import { BASIC_KIND_FIELDS } from "./generated/kinds.js";

const card = defineKind({
  name: "card",
  tag: "article",
  baseClass: "nl-card",
  fields: BASIC_KIND_FIELDS.card,
  // create / update 可以省略
});
```

所以契约只有一个来源：改字段只改 `kinds.json`，跑 `npm run gen`，五份产物一起更新；
`npm test` 里两条「一一对应」测试会兜住漏实现、漏生成。

### 节点字段与 settings 同名时

`title` 既是节点字段（开发期标签、`data-nl-title`），又是 `card` / `item` 的 settings 字段。
`Sdk.node()` 的规则是**契约声明过的字段优先**：`sdk.card({ title: "x" })` 进 `settings.title`，
不会再被当成节点级标题静默吞掉。节点级的 `title` 请在创建之后直接设置。

## 文本类 kind 的子节点

`text` / `button` / `link` / `tab` 的根元素同时可以接收 `layout` 子节点。文字写在根的第一个子元素 `span` 里（`parts.text`，类名 `nl-<kind>__label`，不带 `data-nl-id`、不进 store）：`settings.text`（`tab` 是 `settings.label`）只更新这个 span，不会清空 `layout` 子节点。没有子节点时仍是纯文本；空文本也保留 span 和子节点。

`.nl-text` / `.nl-button` 等样式类仍挂在根元素上，所以按根元素选择的样式不变。

`card` 的 `settings.text` 有值时写在独立的 `span.nl-card__text` 里，`layout` 子节点挂在 `.nl-card__body` 里；patch 文本只改这个 span，不会清空子节点。正文为空时不挂 span，所以没有正文也没有子节点时 body 仍是空的，`.nl-card__body:empty` 的隐藏规则继续生效。

## 第二批基础组件

`table` / `date` / `popover` / `drawer` / `toast` / `skeleton` 与 `card` 等一起在 `basicKinds`，样式在 `packages/components-basic/styles/basic.css`，字段声明在 `kinds.json` 的 basic 段。

| kind       | 字段                                                                                            | 行为                                                                                                                                                                                                                                                                                                                                                                         |
| ---------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `table`    | `caption` string、`columns` options、`rows` rows                                                | 根是 `<table>`。非空 `caption` 写 `<caption>`；`columns` 的 label 作 `<th scope="col">` 表头；`rows` 的每个字符串数组生成 `<tbody><tr><td>`，每行补足到 `max(columns.length, row.length)` 个单元格。更新同位置复用 `tr` / `td`，多出的行列移除。`rows` 是新的 settings 类型：值必须是 `string[][]`，否则报 `settings` fault。表格数据由 settings 驱动。                      |
| `date`     | `label` / `value` / `min` / `max` / `name` string，`disabled` / `required` / `readonly` boolean | 根是 `<label class="nl-date">`，内含 `span.nl-date__label` 与原生 `<input type="date">`；`label` 为空时隐藏 label span。`value` 是受控的活属性（和 input 一样只在变化时写），`min` / `max` / `name` 写属性，三个 boolean 写原生 property。                                                                                                                                   |
| `popover`  | `label` string、`open` boolean                                                                  | 根是原生 `<details class="nl-popover">`，`summary.nl-popover__trigger` 的文字来自 `label`（缺省 `更多`），`div.nl-popover__panel` 是 layout 容器、id 为 `<节点 id>-panel`，summary 带 `aria-controls`。`open` 不写时保持 details 原生非受控开合；写 boolean 时才受控：设置/移除原生 `open` 并同步 `aria-expanded`。面板在 summary 下方绝对定位，锚点由所在容器提供。         |
| `drawer`   | `open` boolean、`title`、`side` string                                                          | 根 `.nl-drawer` 是遮罩 + 固定边缘面板；`side` 为 `start` / `end`（默认 `end`，走 logical 定位）。根默认 `role="dialog"` / `aria-modal="true"`；有 `title` 且没有 `a11y.label` / `a11y.labelledBy` 时，`aria-labelledby` 指向标题 `<h2>`。`open` 变 true 时调用 `host.enterModal`（焦点陷阱、背景 inert、滚动锁、关闭归还焦点），变 false 时退出；初始打开由 `mounted` 补上。 |
| `toast`    | `text`、`tone` string                                                                           | 根是 `div.nl-toast`，文本在 `span.nl-toast__text`。默认 `role="status"`、`aria-live="polite"`、`aria-atomic="true"`；`tone="error"` 默认升级为 `alert` / `assertive`，显式 `a11y.role` / `a11y.live` 优先。`tone` 可用 info / success / warning / error；组件只画提示条，fixed 定位交给应用容器。                                                                            |
| `skeleton` | `variant` string、`lines` integer、`animated` boolean                                           | 根 `.nl-skeleton` 内放 `span.nl-skeleton__bars` 和 `lines` 条 `span.nl-skeleton__line`（默认 1，夹在 1–50）；`variant` 默认 `text`，支持 `text` / `title` / `circle` / `block` 的 CSS 形状；`animated=true` 才跑脉冲动画（reduced-motion 时关闭）。默认 `aria-hidden="true"`，给了 `a11y.role` / `label` / `labelledBy` 就移除。                                             |

## image 的加载与响应式字段

`image` 的 settings 可选 `srcset` / `sizes` / `loading` / `decoding` / `fetch_priority`（都是 string）和 `width` / `height`（integer）。

- `loading` 缺省或空串写 `lazy`，`decoding` 缺省或空串写 `async`（默认行为不变）；显式值原样写属性。
- `fetch_priority` 映射到 HTML 属性 `fetchpriority`，空串移除属性。
- `srcset` / `sizes` 空串移除属性；`width` / `height` 为有限 number 时写数值属性，否则移除。
- `update` 先写 loading / decoding / fetchpriority / srcset / sizes / width / height，再写 `src`，让浏览器按新提示加载。
- 当前没有 `<picture>` / `<source media>` 的多构图源字段；它不在这组字段的能力里。

## 表单 kind 的原生属性

`input` 的 settings 还包括 `name` / `autocomplete` / `required` / `readonly` / `minlength` / `maxlength` / `pattern`；`textarea` 有 `name` / `autocomplete` / `required` / `readonly` / `minlength` / `maxlength`；`select` 有 `name` / `autocomplete` / `required`。checkbox / radio 的内部控制没有这一组字段。

- `name` / `autocomplete` / `pattern` 空串或未写时移除属性；`minlength` / `maxlength` 是 integer，有限 number 写数值属性，否则移除。
- `required` / `readonly` 是 boolean：走 property（`required` / `readOnly`），没有 `setProp` 的宿主回退写 `required` / `readonly` 属性；清除时移除。注意 setting 名叫 `readonly`，DOM property 是 `readOnly`。
- 原生 `required` 与 `a11y.required` 可以同时表达；`a11y.invalid` / `a11y.errormessage` 在 `docs/reference/accessibility.md` 的字段表里。
- 这些属性是表单语义，不是受控值；引擎不替应用做校验状态机。

## settings 越界就报错

节点的 settings 里出现契约外字段，引擎当场报 `fault("settings")`，不是静默忽略。
`patch` 走 `"settings.xxx"` 时也守同一份契约：字段必须存在且类型正确。静态 bind 的字段名、数据值也走同一套校验。

表单 kind 保持受控快照：settings 里的 value/checked 是应用给的期望值，用户事件的 `payload` 带回 value/checked，应用再 patch；引擎不私藏表单状态。`radio` / `select` 的选项按 value 复用，改 value 或 disabled 不会重建元素；options 的重复 value 会被契约校验拒绝。

## 加一个组件要改哪些地方

核心组件（改引擎）：

1. `schema/tree/kinds.json` —— 声明字段和类型
2. `packages/engine/src/kinds.ts` —— `create()` 造元素、`update()` 写属性
3. `packages/engine/styles/base.css` —— 只认 `data-kind` / `data-variant` / `data-*`
4. 跑 `npm run gen`；引擎测试里「注册表与 kinds.json 一一对应」会兜住漏实现

业务组件（不进引擎包）：

1. `defineKind({ name, fields, create?, update? })`
2. `new Engine({ host, container, kinds: { ...basicKinds, ...myKinds } })`
3. 自己的 CSS；类名建议加前缀，别和 `nl-card` 这类通用名撞（布局包自己的卡片已经改叫 `nl-layout-card`）

## order 与 layout

- 引擎按 `order` 升序排兄弟；同 `order` 时用 id 兜底。
- `order` 在 schema 里可省：`Sdk.document()` 会按 layout 位置补 `10 / 20 / 30…`，
  引擎装载时也会归一化；`replace` / `insert` / `move` 之后顺序按 `order` 稳定。

## 已移除的旧字段

- `chain`（结构地址）和 `ledger`（归属表）是派生数据，已从线格式删掉；父链由树本身表达。
- `partial` 文档（`mount.mode: append | replace`）已从 schema 与样本里删掉——引擎从没实现过它；
  节点上的 `emit` / `source` 也一并删除，不再有「有类型、没行为」的字段。

## 相关测试

- 「注册表与 kinds.json 一一对应」——少一个实现、多一个契约，`npm test` 立刻红
- 「每个 kind 都能造出元素并更新」——防止某个 kind 写了一半
- 「settings 里有契约外的字段就报错」
- 基础组件包有自己的单测：`packages/components-basic/test/kinds.test.ts`
