# 列表窗口化

窗口化让长列表只实例化看得见的一段。它把“总共多少条”和“这一段是什么”拆开：外面负责算可见区间，引擎只负责渲染 `items` 并用内边距撑出滚动条高度。相关：[data-shape.md](data-shape.md)、[long-task.md](long-task.md)、[protocol.md](../reference/protocol.md)。

## 用法

给集合配置加 `window`：

```jsonc
"collection": {
  "source": "big",
  "key": "id",
  "window": { "itemHeight": 40 }, // 行高固定；变高行不支持
  "templates": { "item": { /* ... */ } }
}
```

启用后，`source` 解析出的数据不是数组，而是：

```jsonc
{ "total": 50000, "offset": 200, "items": [/* 只有这一段 */] }
```

引擎只实例化 `items`，并用内边距把总高度撑出来：`padding-top = offset × itemHeight`，`padding-bottom = (total − offset − items.length) × itemHeight`。所以滚动条长度正确，DOM 里始终只有这一段节点。

## 谁算“看得见哪一段”

应用或 SDK 算，因为只有它知道完整数据。引擎把滚动位置和视口高度报出去：

1. 宿主滚动 → 引擎发 `{ t: "geometry", nodeId, x, y, width, height }`。
2. SDK 收到后用 `sdk.windowSlice(all, { offset: y, viewport: height, itemHeight })` 切一段（默认 `overscan` 3 行）。
3. SDK 发 `{ t: "data", patch: { big: slice } }`，引擎只换这一段。

```js
sdk.onGeometry((g) => {
  if (g.nodeId !== scrollerNodeId) return;
  sdk.data({ big: sdk.windowSlice(allItems, { offset: g.y, viewport: g.height, itemHeight: 40 }) });
});
```

## 限制

- 行高必须固定；变高行不支持，见下节。
- 窗口化的集合不能有 layout 子节点（和普通集合一样）。
- 上下留白用的是 `padding`；如果 kind 自带 padding 要留意叠加。
- 只接受数组形态的 `items`（source 解析成 `{ total, offset, items }`）；map 形态加 `window` 不支持，见 [data-shape.md](data-shape.md)。
- `source` 给成数组或 map、item key 缺失或重复、模板不存在，都会在写入前报 `collection` fault，整条 install / data 被拒绝；数据还没到（source 是 `undefined`）不算错。
- `itemHeight` 必须是正数；0 或 NaN 会报 `collection` fault，留白按 0 处理，不写 `NaNpx`。

## 变高行：有意不做

“先量后补”需要记住每行实测高度、维护前缀和、用测量值反推可见区间，并给没量过的行估算高度。数据来自远端、首行高度未知时，复杂度和收益不匹配；这里的列表以固定行高的卡片 / 条目为主。

替代方案：

1. 固定行高，超长内容用 `text-overflow` 或 `-webkit-line-clamp` 收住。
2. 不用窗口化，改用 `installChunked` 分块挂载，配“加载更多”或分页；装载见 [long-task.md](long-task.md)。
3. 真需要自由高度时，把数据切成页，一页一次 `data` 更新，仍然不做虚拟滚动。

## 验证

`npm run bench` 包含窗口化场景；`tools/verify.mjs` 用真浏览器验证五万条列表只保留少量 DOM、滚动后 padding 和条目内容跟着更新；引擎单测覆盖形状与 `itemHeight` 校验。
