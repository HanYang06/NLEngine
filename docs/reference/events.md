# 事件契约

事件名、载荷与传播语义的唯一来源是 `packages/protocol/src/index.ts`：`EVENT_TYPES`、`EventPayload` 与 `EventMessage`。宿主只在这张表里接线，树里的 `on` 用表外事件名会在安装或 patch 时记 `fault("event")`。

## 事件名

`click` / `dblclick` / `contextmenu` / `input` / `change` / `submit` / `reset` / `keydown` / `keyup` / `focusin` / `focusout` / `pointerdown` / `pointerup` / `pointermove` / `pointercancel` / `pointerenter` / `pointerleave` / `wheel` / `mouseenter` / `mouseleave` / `compositionstart` / `compositionupdate` / `compositionend` / `scroll` / `load` / `error` / `animationend` / `transitionend`。

`mouseenter` / `mouseleave` / `pointerenter` / `pointerleave`、`scroll`、资源 `load` / `error` 不冒泡，宿主在捕获阶段接线。其中 enter/leave 类事件只交给被进入/离开节点自己的 handler，不沿树祖先传播；`scroll` / `load` / `error` 的树内派发仍是 target→root。

## 载荷

出站 event 保留旧的字符串 `value`，并增加 JSON 可序列化的 `payload`。按事件类型出现的字段：

| 字段                                                         | 来源                                                 |
| ------------------------------------------------------------ | ---------------------------------------------------- |
| `key` / `code` / `repeat` / `isComposing` / 修饰键           | 键盘                                                 |
| `clientX` / `clientY` / `button` / `buttons` / `pointerType` | 鼠标与指针                                           |
| `relatedTargetId`                                            | relatedTarget 在本树内可映射的节点 id；树外/空不出现 |
| `deltaX` / `deltaY`                                          | wheel                                                |
| `value` / `checked`                                          | input、change；checkbox / radio 有 checked           |
| `data`                                                       | composition 事件                                     |
| `scrollTop` / `scrollLeft`                                   | scroll                                               |
| `propertyName` / `animationName` / `elapsedTime`             | transition / animation                               |

表单控件是受控快照：`settings.value` / `settings.checked` 是应用给的期望值，用户事件里的 `payload.value` / `payload.checked` 是建议的新状态；引擎不私藏表单状态，应用收到事件后再 patch 回去。`radio` 与 `select` 的选项按 value 复用，value/disabled 变化不重建 option/input 元素。

## 集合实例事件的条目身份

集合条目里的节点（实例根及其子孙）触发的事件，在 `EventMessage` 顶层多两个可选字段：

- `collectionId`：拥有这个节点的集合节点 id。
- `itemKey`：该实例对应数据项的 key（`collection.key` 声明的字段值），不是数组下标。

两个字段只在事件目标位于某个集合实例内时出现，跟的是 target 的身份：事件冒泡到实例外、直到根节点，处理器的 `nodeId` 会变，但这两个字段不变；嵌套集合取最近一层集合实例。集合容器节点本身不属于它自己的任何条目实例。数据重排或更新不会改变同一条目的 `itemKey`，条目节点和实例根保持原有身份。`onEvent` 收到的 `EventMessage`、出站 `event` 消息和 TS 的 `SdkEvent` 都有这两个字段；Python `on_event` 收到的 dict 原样带这两个键。它们不在 `payload` 里。

`Engine.dispatch(nodeId, type, value?, payload?)` 接受同一个结构；`onEvent` 与 `OutboundMessage` 都会带上它。除 enter/leave 类事件外，事件从 target 向根依次交给沿途所有绑定了该事件的节点；`{ action, prevent, stop }` 中 `prevent` 只请求阻止浏览器默认行为，`stop: true` 在当前处理器之后停止向上冒泡。`dispatch` 的返回值表示沿途是否有 `prevent`。

## 焦点与滚动命令

`focus { at }` 与 `scrollTo { at, x, y }` 是带 base 的入站命令，走同一套预检/版本/拒绝恢复；Engine 也暴露 `focus(at)` / `scrollTo(at, x, y)`。`modal` 首次 open 的 `enterModal` 只在元素挂到 DOM 之后触发；`focus` 对 checkbox/radio 使用组件提供的内部 focusTarget。
