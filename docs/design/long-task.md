# 大树装载的分块调度

`installChunked(doc, { chunkSize?, schedule? })` 是 `install` 的异步版本：结果一致，但每挂 `chunkSize`（默认 500）个节点就让出一次主线程，避免一次性挂大树时长时间阻塞页面。集合的窗口化解决“每次只渲染一段”，分块装载解决“一次性挂太多”。相关：[windowing.md](windowing.md)、[update-and-fallback.md](update-and-fallback.md)。

```ts
await engine.installChunked(doc, {
  chunkSize: 500,
  schedule: () => new Promise((resolve) => setTimeout(resolve, 0)), // 默认就是这个
});
```

与 `install(doc)` 相同：先卸载旧树，挂载后统一对齐顺序。挂载过程迭代式进行，父亲先于孩子；全部挂完再统一做一次顺序对齐（顺序本来就是对的，不会移动 DOM）。结果和 `install` 的节点、DOM 顺序一致，已有测试对比两边。

## 仍然会阻塞的部分

集合的展开仍然是同步的。一棵树如果带五万条、又没做窗口化的列表，那一段会一口气展开完；分块不会打断它。

理由是：这种列表应该使用 [窗口化](windowing.md)，两套机制叠在一起没有额外收益。

## 验证与边界

- 单测：`packages/engine/test/engine.test.ts` 的“分块装载”覆盖 DOM 顺序和节点数与 `install` 一致。
- 浏览器：`npm run verify` 用 `apps/demo/chunked.html` 对比一次装载与分块装载，并确认中途让出主线程。
- `npm run bench` 量的是同步 `install`；分块版的总耗时只多出调度开销。
