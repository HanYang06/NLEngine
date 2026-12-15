# 组件（kind）：分层、契约与扩展

## 分层

| 层                 | 包                          | 组件                                                                                                                                                                                  |
| ------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 核心（引擎自带）   | `packages/engine`           | 结构件 `app` `column` `row` `grid` `list`；内容件 `text` `button` `input` `textarea` `checkbox` `select` `image` `link` `radio` `spinner`；浮层 `modal`；导航件 `tabs` `tab` —— 18 个 |
| 基础（可选组件包） | `packages/components-basic` | `card` `item` `panel` `split` —— 4 个                                                                                                                                                 |

核心只带「把树摆出来」所必需的那一层：容器、文字、按钮、输入框。
有业务味道的（卡片、列表条目、面板、分栏）搬到 `@hanyang06/components-basic`，应用不需要就不装。

`image` / `link` 是不可再拆的叶子内容件，`radio` 是表单语义，`spinner` 是状态反馈——这些没有替代品，所以留在 core。表格、日期、浮层定位这类组合件不进 core。

历史上 `kinds.json` 里有过 25 个 kind（audio / waveform / hotkey / tile …），那是从隔壁项目复制来的界面，不是这个引擎该决定的东西，已经删掉。

## 契约来源

```
schema/tree/kinds.json
  ├─ core   十八个核心组件（引擎实现）
  └─ basic  四个基础组件（@hanyang06/components-basic 实现）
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
