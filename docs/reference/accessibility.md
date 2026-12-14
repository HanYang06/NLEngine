# 无障碍与焦点关联

`a11y` 字段写在节点上，由引擎和 kind 落到 DOM；节点 id 同时是可访问名称等引用的目标。相关：[engine-api.md](engine-api.md)（`Kind`、`applyCommon`）、[events.md](events.md)、[kinds.md](kinds.md)。

## a11y 字段到 DOM

| 字段          | 落到                                          |
| ------------- | --------------------------------------------- |
| `role`        | `role`                                        |
| `label`       | `aria-label`                                  |
| `description` | `aria-description`                            |
| `labelledBy`  | `aria-labelledby`（填另一个节点的 id）        |
| `describedBy` | `aria-describedby`（填另一个节点的 id）       |
| `live`        | `aria-live`（`polite` / `assertive` / `off`） |

`modal` / `tabs` / `tab` 这类有语义的 kind 会自己补关键角色（`dialog`、`tablist`、`tab`）与状态（`aria-modal`、`aria-selected`）。

## 节点 id 就是 DOM id

引擎在 `applyCommon` 给每个节点根元素写 `id = node.id`，与 `data-nl-id` 同值；节点 id 仍然是树里的唯一身份。
`a11y.labelledBy` / `a11y.describedBy` 和 `tab.controls` 填的是节点 id，可以用空格分隔多个（IDREF 列表）；引擎校验引用必须在当前树中存在，否则记 `fault("tree")`。`tab.controls` 这类 ID 引用的校验也走同一套规则。

## 输入控件要有可访问名称

`input` / `textarea` / `select` 自身没有 label 字段。用同树的 `text` 节点作为标签，并让控件 `a11y.labelledBy` 指向它：

```jsonc
{ "id": "0000000000000001", "kind": "text", "settings": { "text": "邮箱" } },
{ "id": "0000000000000002", "kind": "input", "a11y": { "labelledBy": "0000000000000001" } }
```

真浏览器验收会通过可访问名称查询（例如 getByRole 的 textbox name）确认这一条，而不是只看属性字符串。

## 焦点

- 换页保存的是活动元素本身，包含 checkbox / radio 内部 input；`Handle.parts.focusTarget` 给复合组件提供缺省的内部焦点目标。
- `Engine.focus(at)` 和 `focus { at }` 消息走同一套 focusTarget 逻辑。
- `modal` 的 `enterModal` 只在元素真正挂载后触发（`Kind.mounted` 幂等钩子）；多个打开的模态按栈共享焦点陷阱，只有栈顶接收 Tab 循环。打开时宿主还会锁住 html/body 的滚动，并把栈顶 modal 路径之外的同级子树设为 `inert`；嵌套时按栈顶重算，最后一个关闭时恢复。Esc 仍由应用用 `on.keydown` 驱动关闭，不是 modal 的隐式行为。

### 由应用驱动 Esc

`modal` 不隐式监听 Escape。把 `keydown` 挂到树根（或 modal 节点自己的 `on`），在 `onEvent` 里判断 `event.value`：

```ts
sdk.node("app", {
  on: { keydown: "action.escape" },
  layout: [modal, ...],
});

sdk.onEvent((event) => {
  if (event.action === "action.escape" && event.value === "Escape") {
    sdk.patch(modal.id, { "settings.open": false });
  }
});
```

焦点在 modal 内时 `keydown` 会沿树冒泡到根上的 handler；应用只需要关掉自己状态里的 `open`。需要限制为只关栈顶模态时，在 handler 里自行判断当前打开的 modal。

- 可访问性审计的 axe 门槛在 `verify:foundation` 中执行；真机走查还没有自动化。

## 相关

- 节点字段与 `applyCommon` 见 [engine-api.md](engine-api.md)。
- 焦点在换页中的保存与恢复见 [engine-core.md](../design/engine-core.md)。
- 测试位置见 [testing.md](../process/testing.md)。
