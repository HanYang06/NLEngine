# slot：节点布局字段

`slot` 是节点上的布局覆盖，所有 kind 共用同一套规则。数字按 px，字符串原样进 CSS（`%`、`clamp()`、`min()` 都可以）。颜色、圆角、阴影不在这里，那些归 kind 的 CSS；`class` 是逃生口。

字段的权威定义在 `packages/protocol/src/index.ts` 的 `Slot` 与 `schema/tree/tree.schema.json`；引擎实现见 `packages/engine/src/kinds.ts` 的 `applySlot`，校验见 `packages/engine/src/validate.ts` 的 `validateSlot`。

| 分组       | 字段                                  | 取值                                                | 写到元素上的 CSS / 数据                                                         |
| ---------- | ------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------- |
| 尺寸       | `size.width` / `size.height`          | 字符串或数字                                        | `width` / `height`；同时写 `--nl-w` / `--nl-h`                                  |
| 尺寸       | `minSize.*` / `maxSize.*`             | 同上                                                | `min-width` / `min-height` / `max-width` / `max-height`；同时写 `--nl-min-w` 等 |
| 间距       | `padding` / `margin` / `gap`          | 字符串或数字                                        | 同名 CSS 属性；`padding` 与 `gap` 同时写 `--nl-pad` / `--nl-gap`                |
| 比例       | `aspectRatio`                         | 字符串或数字                                        | `aspect-ratio`                                                                  |
| 弹性布局   | `flow`                                | `row` / `column` / `row-wrap` / `column-wrap`       | `flex-direction` 与 `flex-wrap`，并写 `data-flow`                               |
| 弹性布局   | `justify`                             | `start` / `center` / `end` / `between` / `around`   | `justify-content`，并写 `data-justify`                                          |
| 弹性布局   | `items`                               | `start` / `center` / `end` / `stretch` / `baseline` | `align-items`，并写 `data-items`                                                |
| 弹性布局   | `align`                               | `start` / `center` / `stretch`                      | `align-self`，并写 `data-align`                                                 |
| 弹性布局   | `grow` / `shrink`                     | 非负数字                                            | `flex-grow` / `flex-shrink`；同时写 `--nl-grow` / `--nl-shrink`                 |
| 弹性布局   | `basis`                               | 字符串或数字                                        | `flex-basis`；同时写 `--nl-basis`                                               |
| 溢出与滚动 | `overflow`                            | `visible` / `hidden` / `clip` / `auto`              | `overflow-x` 与 `overflow-y`                                                    |
| 溢出与滚动 | `scroll`                              | `x` / `y` / `both`                                  | 把对应方向的 `overflow` 设为 `auto`，并写 `data-scroll`                         |
| Grid       | `gridArea` / `gridColumn` / `gridRow` | 字符串                                              | `grid-area` / `grid-column` / `grid-row`                                        |
| Grid       | `justifySelf`                         | `start` / `center` / `end` / `stretch`              | `justify-self`                                                                  |
| 定位       | `position`                            | `relative` / `absolute` / `fixed` / `sticky`        | `position`                                                                      |
| 定位       | `top` / `right` / `bottom` / `left`   | 字符串或数字                                        | 同名 CSS 属性，数字按 px                                                        |
| 定位       | `zIndex`                              | 整数                                                | `z-index`                                                                       |

补充说明：

- `scroll` 与 `overflow` 同时出现时，`scroll` 覆盖对应方向的 `overflow`。
- 元素级 CSS 属性通过 `Host.setStyle` 写入，用来压过 kind 的默认规则；宿主没有实现 `setStyle` 时，只会写 `--nl-*` 变量和 `data-*` 属性。
- `hidden` 是节点字段，不在 `slot` 里；它写 `data-nl-hidden`，不会销毁节点。
- 节点根元素默认 `box-sizing: border-box`；组件默认值写在 `var(--nl-*, 默认值)` 里。`slot` 声明通过元素级 CSS 属性覆盖组件规则，缺省时清掉，回到组件默认。
- `slot` 中出现未声明的字段会记 `fault("tree")`，不会静默忽略。
- 断点、视口协议与容器查询见 [responsive.md](responsive.md)；哪些组件默认值消费了 `--nl-*` 变量，看 `packages/engine/styles/base.css`。
