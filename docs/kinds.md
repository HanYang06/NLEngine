# 组件：引擎只带核心，业务自己带

## 现在有哪两层

| 层                 | 包                          | 组件                                                        |
| ------------------ | --------------------------- | ----------------------------------------------------------- |
| 核心（引擎自带）   | `packages/engine`           | `app` `column` `row` `list` `text` `button` `input` —— 7 个 |
| 基础（可选组件包） | `packages/components-basic` | `card` `item` `panel` `split` —— 4 个                       |

核心只带「把树摆出来」所必需的那一层：容器、文字、按钮、输入框。
有业务味道的（卡片、列表条目、面板、分栏）搬到 `@nl/components-basic`，应用不需要就不装。

历史上 `kinds.json` 里有过 25 个 kind（audio / waveform / hotkey / tile …），那是从隔壁项目复制来的界面，不是这个引擎该决定的东西，已经删掉。

## 契约源在哪

```
schema/tree/kinds.json          核心 7 个的字段与类型
        │  npm run gen
        ├──► packages/engine/src/generated/kinds.ts   kind 名单 + 字段类型 + 运行时校验表
        └──► packages/sdk-ts/src/generated/kinds.ts   同一份
```

基础组件的字段**不在** `kinds.json` 里，而是在 `defineKind({ fields })` 里声明：

```ts
const card = defineKind({
  name: "card",
  tag: "article",
  baseClass: "nl-card",
  fields: { title: "string", meta: "string", text: "string" },
  // create / update 可以省略
});
export const basicKinds = { card, item, panel, split };
```

于是「契约只有一个来源」这句话现在只对核心组件成立。基础组件是**第二个声明点**，
由此带来两个已知问题（都要修，见 [backlog.md](backlog.md) P1-04）：

- SDK 的 `KIND_FIELDS` 只看得到核心 7 个，`sdk.node("card", { meta })` 会抛错，
  而 `sdk.node("card", { title })` 会被当成节点级 `title` 静默吞掉。
- 没有任何检查保证 `defineKind.fields` 与文档/样式一致。

## settings 越界就报错

节点的 settings 里出现契约外字段，引擎当场报 `fault("settings")`，不是静默忽略。
`patch` 走 `"settings.xxx"` 时也守同一份契约。

## 加一个组件要动哪几处

核心组件（改引擎）：

1. `schema/tree/kinds.json` —— 声明字段和类型
2. `packages/engine/src/kinds.ts` —— `create()` 造元素、`update()` 写属性
3. `packages/engine/styles/base.css` —— 只认 `data-kind` / `data-variant` / `data-*`
4. 跑 `npm run gen`；引擎测试里「注册表与 kinds.json 一一对应」会兜住漏实现

业务组件（不进引擎包）：

1. `defineKind({ name, fields, create?, update? })`
2. `new Engine({ host, container, kinds: { ...basicKinds, ...myKinds } })`
3. 自己的 CSS；类名建议加前缀，别和 `nl-card` 这类通用名撞（见 P2-06）

## order：权威顺序是 order，不是 layout

- 引擎按 `order` 升序排兄弟；同 `order` 时用 id 兜底。
- `order` 在 schema 里是可选的，但**缺省时行为不一致**：`install` 会按 layout 里的位置，
  而 `replace` / `insert` / `move` 之后会按 id 重排（实测 A,B → B,A）。
  这是缺陷，编号 P1-01；修好之前，手写树请显式给 `order`（`10` / `20` / `30`）。

## 树格式的重置

- `chain`（结构地址）和 `ledger`（归属表）是派生数据，已从线格式删掉；父链由树本身表达。
- `partial` 文档（`mount.mode: append | replace`）只留在 schema 里，引擎没有实现，
  schema 侧的去留见 P1-09。

## 兜住它的测试

- 「注册表与 kinds.json 一一对应」——少一个实现、多一个契约，`npm test` 立刻红
- 「每个 kind 都能造出元素并更新」——防止某个 kind 写了一半
- 「settings 里有契约外的字段就报错」
- 基础组件目前没有单测（P1-04 补）
