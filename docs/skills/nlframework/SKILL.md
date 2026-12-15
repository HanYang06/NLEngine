---
name: nlframework
description: "Use when building browser UI or server-side trees with NLFramework (NL): @hanyang06/nlframework (aggregate install), @hanyang06/engine, @hanyang06/sdk, @hanyang06/protocol, create-nlframework, or the Python nl_sdk. Covers installation, tree documents, data binding, collections, events, pages, styling, JS/TS usage, and Python usage."
---

# NLFramework 使用 Skill

这是给**使用 NLFramework 的外部 AI** 的入口，不是仓库维护文档。先读这一页，再按任务打开一个篇章：

| 你要做的事                                                    | 打开                                                              |
| ------------------------------------------------------------- | ----------------------------------------------------------------- |
| 用 JavaScript 或 TypeScript 在浏览器里渲染 UI、造树、处理事件 | [JavaScript / TypeScript 篇](references/javascript-typescript.md) |
| 在 Python 服务端造树、生成 JSON、接收浏览器引擎的消息         | [Python 篇](references/python.md)                                 |
| Python 服务端 + 浏览器渲染都要                                | 先读 JS/TS 篇的浏览器接线，再读 Python 篇的收发循环               |

**共两个篇章。** JS 和 TS 不分开：同一个 `@hanyang06/sdk` 包、同一套运行时 API；TS 只是多了生成的类型和 `tsc` 检查。

## 先用 30 秒建立正确心智

- 输入是一棵**可序列化的树**（JSON），输出是浏览器里的 **DOM**。没有 HTML 模板、JSX、vnode、render 函数，也不要写 `innerHTML`；唯一例外是可选 SSR 适配器在响应边界把 Engine 已渲染的结构序列化（见 [design/ssr.md](../../design/ssr.md)）。
- **SDK** 只做三件事：造节点、组装文档、收发协议消息。它**不求值**；数据绑定、集合展开和 DOM 更新由浏览器里的 **Engine** 完成。
- 浏览器端：`new Engine({ host: new DomHost(), container })` 负责渲染；`bindEvents(container, engine, host)` 必须接上，事件和输入法保护才会工作。
- 同进程：`sdk.connect((m) => engine.receive(m))` 加 `engine.onOutbound((m) => sdk.receive(m))`。跨进程只交换 JSON——Python 属于这一种。
- 当前 npm 包在 alpha 线（写作时为 `0.1.0-alpha.3`）；高层 `Handle` / `Ui` / `App` / `Router` 是实验层，生产代码优先用低层 `Sdk`。
- 默认安装入口是聚合包 `@hanyang06/nlframework`：`npm i @hanyang06/nlframework` 一次装全五个运行时包，根入口重导出 engine、基础组件、主题与 `Sdk`。下文示例沿用原包路径；使用聚合入口时也可从 `/engine` 等子路径导入。

## 树长什么样

每个节点是一个对象，常用字段：

| 字段                                          | 说明                                                                                        |
| --------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `id`                                          | 节点身份。SDK 的 `node()` / `document()` 会生成，不要手改已有节点 id。                      |
| `kind`                                        | 组件名，见下表。                                                                            |
| `settings`                                    | 组件字段。在 SDK 调用里**平铺**：`sdk.button({ text: "保存" })`。                           |
| `layout`                                      | 子节点数组。                                                                                |
| `order`                                       | 兄弟排序号；省略时 `document()` 会按 `layout` 位置补 `10 / 20 / 30…`。                      |
| `bind`                                        | 把 settings 字段绑定到数据路径：`bind: { text: "profile.name" }`。                          |
| `on`                                          | 事件到 action：`on: { click: "action.save" }`，或 `{ action, prevent?, stop? }`。           |
| `collection`                                  | 数据驱动列表：`source`、`key`、`templates`，可选 `select` / `window`。                      |
| `slot`                                        | 节点级布局覆盖：`gap` / `padding` / `size` / `grow` / `flow` / `gridArea` / `position` 等。 |
| `a11y` / `class` / `title` / `hidden` / `dir` | 无障碍字段、CSS 类、开发期标题、不销毁的隐藏开关、书写方向。                                |

## kind 速查

核心 kind（引擎自带，18 个）。右列是 settings 字段，调用 SDK 时平铺写：

| kind                         | settings                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------- |
| `app` `column` `list` `tabs` | （无）                                                                        |
| `row`                        | `spread: boolean`                                                             |
| `grid`                       | `columns` `rows` `areas` `auto_flow` `auto_rows` `auto_columns`（CSS 字符串） |
| `text`                       | `text` `kind`（如 `"title"` / `"muted"`）                                     |
| `button`                     | `text` `variant` `disabled`                                                   |
| `input`                      | `placeholder` `value` `type` `disabled`                                       |
| `textarea`                   | `placeholder` `value` `rows` `disabled`                                       |
| `checkbox`                   | `label` `checked` `disabled`                                                  |
| `select`                     | `value` `options`（`[{ value, label? }]`） `disabled`                         |
| `radio`                      | `label` `value` `options` `disabled`                                          |
| `image`                      | `src` `alt` `fit`                                                             |
| `link`                       | `text` `href` `external`                                                      |
| `spinner`                    | `label`                                                                       |
| `modal`                      | `open`                                                                        |
| `tab`                        | `label` `selected` `controls`                                                 |

基础组件包 `@hanyang06/components-basic`（10 个）：使用前要在 Engine 里 `kinds: basicKinds` 并引入它的 CSS。`card`（`title` `meta` `text`）、`item`（`title` `meta`）、`panel`、`split`、`table`（`caption` `columns` `rows`）、`date`（`label` `value` `min` `max`）、`popover`（`label` `open`，原生 details/summary）、`drawer`（`open` `title` `side`）、`toast`（`text` `tone`）、`skeleton`（`variant` `lines` `animated`）。细节见 [kinds.md](../../reference/kinds.md)。

**不要发明 kind 或 settings 字段**：未知 settings 会产生 `fault("settings")`，未知 kind 会产生 `fault("kind")`。

## 最容易踩的 6 个坑

1. **不要拼 HTML**，也不要写 `document.createElement` / `innerHTML`；DOM 由 Engine 管（SSR 适配器只能序列化 Engine 已经渲染出的结构）。
2. **样式**：单独安装时先引 `@hanyang06/engine/styles.css`，用基础组件再引 `@hanyang06/components-basic/styles.css`；用聚合入口就引 `@hanyang06/nlframework/styles.css` 与 `@hanyang06/nlframework/themes/light.css`。自定义样式写到 `class` 加自己的 CSS；没有 `style` 字段。
3. **受控输入**：`input` / `checkbox` 的显示值由 `settings.value` / `settings.checked` 决定。用户事件的 `event.value` / `event.payload.checked` 是建议值，收到后要 `patch` 回 `settings`。
4. **动态数据别重建树**：用 `sdk.data({ ... })` 更新数据，单字段用 `sdk.patch(id, { "settings.text": "..." })`。列表的 `collection.key` 必须存在且唯一。
5. **`sdk.onFault` 要接上**：`fault` 说明树或消息被拒；不要忽略后继续发下一步。
6. **高层 API 是实验层**：`Handle` / `Ui` / `App` / `Router` 不稳定；直接用 `Sdk`（低层）最可靠。

## 需要细节时

- [Engine / Host / Kind API](../../reference/engine-api.md)
- [SDK、主题与 Python API](../../reference/sdk-api.md)
- [kind 契约与扩展](../../reference/kinds.md)
- [事件名与载荷](../../reference/events.md)
- [slot 布局字段](../../reference/slot.md)
- [协议、错误码与传输](../../reference/protocol.md)
- [响应式与视口](../../reference/responsive.md)
