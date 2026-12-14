# 无障碍与焦点关联

## 节点 id 就是 DOM id

引擎在 `applyCommon` 给每个节点根元素写 `id = node.id`，与 `data-nl-id` 同值；节点 id 仍然是树里的唯一身份。
`a11y.labelledBy` / `a11y.describedBy` 和 `tab.controls` 填的是**节点 id**，可以用空格分隔多个（IDREF 列表）；引擎校验引用必须在当前树中存在，否则记 `fault("tree")`。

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
- `modal` 的 `enterModal` 只在元素真正挂载后触发（`Kind.mounted` 幂等钩子）；多个打开的模态按栈共享焦点陷阱，只有栈顶接收 Tab 循环。Esc 仍由应用用 `on.keydown` 驱动关闭，不是 modal 的隐式行为。
- 可访问性审计的 axe 门槛在 `verify:foundation` 中执行；真机走查仍归 P4-09。
