# 事件契约

事件名、载荷与传播语义的唯一位于 `packages/protocol/src/index.ts`：`EVENT_TYPES`、`EventPayload` 与 `EventMessage`。宿主只在这张表里接线，树里的 `on` 用表外事件名会在安装或 patch 时记 `fault("event")`。

## 事件名

`click` / `dblclick` / `contextmenu` / `input` / `change` / `submit` / `reset` / `keydown` / `keyup` / `focusin` / `focusout` / `pointerdown` / `pointerup` / `pointermove` / `pointercancel` / `wheel` / `mouseenter` / `mouseleave` / `compositionstart` / `compositionupdate` / `compositionend` / `scroll` / `load` / `error` / `animationend` / `transitionend`。

`mouseenter` / `mouseleave`、`scroll`、资源 `load` / `error` 不冒泡，宿主在捕获阶段接线。

## 载荷

出站 event 保留旧的字符串 `value`，并增加 JSON 可序列化的 `payload`。按事件类型出现的字段：

| 字段 | 来源 |
| --- | --- |
| `key` / `code` / `repeat` / `isComposing` / 修饰键 | 键盘 |
| `clientX` / `clientY` / `button` / `buttons` / `pointerType` | 鼠标与指针 |
| `deltaX` / `deltaY` | wheel |
| `value` / `checked` | input、change；checkbox / radio 有 checked |
| `data` | composition 事件 |
| `scrollTop` / `scrollLeft` | scroll |
| `propertyName` / `animationName` / `elapsedTime` | transition / animation |

`Engine.dispatch(nodeId, type, value?, payload?)` 接受同一个结构；`onEvent` 与 `OutboundMessage` 都会带上它。当前事件从目标节点向上找到最近的、绑定了该类型事件的祖先就停（P0-06 再改成完整冒泡与 `stop`）。
