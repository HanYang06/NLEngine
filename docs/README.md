# 文档索引

当前进度只看两处：[status.md](status.md)（能力与证据）、[backlog.md](backlog.md)（排期）。

| 文档                                                     | 讲什么                                              | 类型                                 |
| -------------------------------------------------------- | --------------------------------------------------- | ------------------------------------ |
| [../README.md](../README.md)                             | 怎么装、怎么跑、仓库长什么样                        | 入口                                 |
| [status.md](status.md)                                   | 每项能力的实现状态、验证证据、已知缺口              | 现状（唯一状态源）                   |
| [backlog.md](backlog.md)                                 | 按 P1–P5 排的待办与验收标准                         | 现状（唯一排期源）                   |
| [testing.md](testing.md)                                 | 测试分层、命令、覆盖率口径、样本与 CI               | 现状                                 |
| [release.md](release.md)                                 | 发布口径、包顺序、`alpha` 预发布 tag 与发布前后检查 | 现状（流程）                         |
| [releases/v0.1.0-alpha.md](releases/v0.1.0-alpha.md)     | 首个公开 alpha 的发布说明                           | 发布说明                             |
| [releases/v0.1.0-alpha.2.md](releases/v0.1.0-alpha.2.md) | 0.1.0-alpha.2 的发布说明                            | 发布说明                             |
| [dogfood-0.1.0-alpha.md](dogfood-0.1.0-alpha.md)         | 0.1.0-alpha 的外部 dogfood 记录与回填               | 现状                                 |
| [api.md](api.md)                                         | Engine / Host / Kind / Sdk / 协议 / 错误码          | 现状                                 |
| [kinds.md](kinds.md)                                     | 组件契约为什么只剩这些、加一个组件要动哪几处        | 现状                                 |
| [accessibility.md](accessibility.md)                     | DOM id、label 关联、焦点与模态生命周期              | 现状                                 |
| [events.md](events.md)                                   | 事件名表、结构化载荷与当前传播语义                  | 现状                                 |
| [responsive.md](responsive.md)                           | 响应式谁负责、断点与盒模型、视口协议、移动端基线    | 现状（设计口径）                     |
| [engine-core.md](engine-core.md)                         | 骨架树、位置、换页时 DOM 怎么动                     | 现状                                 |
| [one-representation.md](one-representation.md)           | 为什么只要树和 DOM 两个表示                         | 设计理由                             |
| [update-and-fallback.md](update-and-fallback.md)         | 四种更新的优先级、失败就跳级回退                    | 设计理由（可观测性未落地，见 P2-08） |
| [windowing.md](windowing.md)                             | 五万条只渲染看得见的那段，谁算可见区间              | 现状                                 |
| [data-shape.md](data-shape.md)                           | 数组形态与 map 形态的更新成本差                     | 现状                                 |
| [long-task.md](long-task.md)                             | 长任务现状：分块装载解决了什么、还留着什么口子      | 现状                                 |
| [first-paint.md](first-paint.md)                         | 首屏瓶颈拆解与构建期编译方案                        | 设计稿（未落地）                     |
| [pitfalls.md](pitfalls.md)                               | 前人踩过的坑 + 我们自己踩过的坑，逐条对照           | 历史教训                             |
| [sdk-and-loop.md](sdk-and-loop.md)                       | SDK 的职责边界、一次点击走完一圈                    | 现状（高层层部分为实验）             |
| [remote.md](remote.md)                                   | SDK 在服务端、引擎在浏览器，只交换 JSON             | 现状                                 |
| [tech-stack.md](tech-stack.md)                           | 借什么（浏览器/TS/测试）、自己写什么                | 设计理由                             |

## 维护约定

- 新增能力：先在 [status.md](status.md) 加一行，再在 [backlog.md](backlog.md) 关掉对应条目。
- 新增文档：在本表登记，并标注类型（现状 / 设计稿 / 历史教训）。
- 不在文档里写「将来会做」；将来只写在 [backlog.md](backlog.md)。
- `npm run check:docs` 会检查索引与状态表的可核对项（链接、编号、证据路径）。
