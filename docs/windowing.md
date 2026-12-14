# 窗口化：五万条只渲染看得见的

## 怎么用

树里给 `collection` 加一个 `window`：

```jsonc
"collection": {
  "source": "big",
  "key": "id",
  "window": { "itemHeight": 40 },   // 行高固定——变量高的先别用窗口化
  "templates": { "item": { ... } }
}
```

这时 `source` 解析出来的**不是数组**，而是：

```jsonc
{ "total": 50000, "offset": 200, "items": [/* 只有这一段 */] }
```

引擎只实例化 `items`，并用内边距把总高度撑出来：

- `padding-top = offset × itemHeight`
- `padding-bottom = (total − offset − items.length) × itemHeight`

所以滚动条长度是对的，但 DOM 里永远只有那几十个节点。

## 谁来算"看得见哪一段"

**外面算**（SDK / 应用），因为只有它知道总数据。引擎负责把滚动位置和视口高度报出去：

1. 宿主滚动 → 引擎发出 `{ t: "geometry", nodeId, x, y, width, height }`
2. SDK 收到 → 用 `sdk.windowSlice(all, { offset: y, viewport: height, itemHeight })` 切一段
3. SDK 发 `{ t: "data", patch: { big: slice } }`
4. 引擎只换这一段

```js
sdk.onGeometry((g) => {
  if (g.nodeId !== scrollerNodeId) return;
  sdk.data({ big: sdk.windowSlice(allItems, { offset: g.y, viewport: g.height, itemHeight: 40 }) });
});
```

## 实测

`npm run bench`：

| 场景                         | 结果                            |
| ---------------------------- | ------------------------------- |
| 非窗口化，5 万条，改一条数据 | 33.9 ms                         |
| 非窗口化，5 万条，装载       | 322.7 ms                        |
| **窗口化，5 万条，滚一段**   | **0.17 ms**，树里只有 33 个节点 |

> 数字来自 `npm run bench`（热身 1 次 + 7 次中位数，输出带机器信息）；机器不同会有 1.5–2× 差异。要自己的数字就跑 `npm run bench`。

端到端（真浏览器）也验了：五万条列表里 DOM 只有 24 个条目，滚动 8000px 之后 padding-top 变成 7880px、条目内容跟着换，节点数不变。

## 限制

- **行高必须固定**。变量高度的列表要等以后做"先量后补"。
- 窗口化的集合**不能有 layout 子节点**（和普通集合一样）。
- 上下留白用的是 `padding`，如果你的 kind 自带 padding 需要留意叠加。
- 窗口化只接受**数组形态**的 `items`（source 解析成 `{ total, offset, items }`）；map 形态 + window 不支持，见 P2-07。
- source 给成数组或 map、item key 缺失或重复、模板不存在都会在写入前报 `collection` fault，整条 install/data 被拒绝（不会静默渲染空白或回退下标）；数据还没到（source 是 `undefined`）不算错。
- `itemHeight` 必须是正数；给 0 / NaN 会报 `collection` fault，留白按 0 处理，不会写出 `NaNpx`。

## 变高行：有意不做，怎么绕

「先量后补」要做四件事：记住每行的实测高度、维护前缀和、滚动时用测量值反推可见区间、没量过的行先估一个高度。
数据来自远端、首屏行高未知时，这套机制的复杂度和收益不匹配——这个项目里的列表绝大多数是固定行高的卡片/条目。

替代方案：

1. **固定行高 + 内容策略**：行高给死，超长内容用 `text-overflow` / `-webkit-line-clamp` 收住；
2. **不走窗口化**：用 `installChunked` 分块挂载，配「加载更多」/分页；
3. 真需要自由高度时，把数据切成「页」，一页一次 `data` 更新，仍然不做虚拟滚动。
