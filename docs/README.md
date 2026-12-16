# NLFramework 内部文档

这是给维护者和 agent 看的项目内部文档，不是对外使用教程。它回答三件事：现在做到哪了、接下来做什么、为什么这么做。

## 先看哪一页

| 你要做的事                                        | 先读                                                                                                           |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 看某项能力做到哪、证据、缺口                      | [status.md](status.md)                                                                                         |
| 认领下一件事、看验收标准                          | [backlog.md](backlog.md)                                                                                       |
| 按规矩写或改文档                                  | [process/writing.md](process/writing.md)                                                                       |
| 跑测试、加测试                                    | [process/testing.md](process/testing.md)                                                                       |
| [process/performance.md](process/performance.md)  | 服务端并发基准、确定性性能守卫与基线。                                                                         |
| 发一个版本                                        | [process/release.md](process/release.md)                                                                       |
| 查公开 API、Engine、Host、kind、SDK、协议、错误码 | [reference/api.md](reference/api.md)                                                                           |
| 加或改一个组件，查组件分层                        | [reference/kinds.md](reference/kinds.md)                                                                       |
| 查事件名、事件载荷、传播语义                      | [reference/events.md](reference/events.md)                                                                     |
| 改无障碍、焦点、模态                              | [reference/accessibility.md](reference/accessibility.md)                                                       |
| 改响应式、断点、视口、布局字段                    | [reference/responsive.md](reference/responsive.md)、[reference/slot.md](reference/slot.md)                     |
| 改引擎语义、换页、更新、数据                      | [design/engine-core.md](design/engine-core.md)、[design/update-and-fallback.md](design/update-and-fallback.md) |
| 看哪些坑已经踩过、怎么防的                        | [history/pitfalls.md](history/pitfalls.md)                                                                     |
| 给外部 AI 加载使用说明 Skill                      | [skills/nlframework/SKILL.md](skills/nlframework/SKILL.md)                                                     |

## 按问题找

| 遇到的情况                                        | 先看                                                                                               |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 改一个字段 / 选了更新的方式但界面不对             | [design/update-and-fallback.md](design/update-and-fallback.md)                                     |
| 换页后焦点、滚动位置不对，或页面状态没保留        | [design/engine-core.md](design/engine-core.md)、[reference/engine-api.md](reference/engine-api.md) |
| 写了 `slot` 但尺寸、间距、grid、定位没生效        | [reference/slot.md](reference/slot.md)、[reference/responsive.md](reference/responsive.md)         |
| 列表很长卡顿，或滚动后条目不对                    | [design/windowing.md](design/windowing.md)、[design/data-shape.md](design/data-shape.md)           |
| 事件没触发、冒泡顺序不对，或想问 payload 里有什么 | [reference/events.md](reference/events.md)、[reference/engine-api.md](reference/engine-api.md)     |
| 表单值没更新、选项被重建、输入法打断输入          | [reference/events.md](reference/events.md)、[reference/kinds.md](reference/kinds.md)               |
| 要加一个 kind，或改了契约字段                     | [reference/kinds.md](reference/kinds.md)、[reference/engine-api.md](reference/engine-api.md)       |
| 远程驱动断线、resync 或版本对不上                 | [design/remote.md](design/remote.md)、[reference/protocol.md](reference/protocol.md)               |
| 不知道某个能力到底有没有                          | [status.md](status.md)                                                                             |
| 测试失败、要加测试或查 CI                         | [process/testing.md](process/testing.md)                                                           |
| 要发版或发布失败                                  | [process/release.md](process/release.md)                                                           |
| 写或改内部文档                                    | [process/writing.md](process/writing.md)                                                           |

## 目录

### 现状与队列（单一来源）

| 文档                     | 内容                                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| [status.md](status.md)   | 能力现状、验证证据、已知缺口。唯一状态表，其他文档只链接不复述。                                            |
| [backlog.md](backlog.md) | 未完成事项、验收标准、状态。唯一队列；完成记录在 [history/backlog-archive.md](history/backlog-archive.md)。 |

### reference/ — 契约与参考

| 文档                                                     | 内容                                                                 |
| -------------------------------------------------------- | -------------------------------------------------------------------- |
| [reference/api.md](reference/api.md)                     | API 入口：按使用者指到下面三页。                                     |
| [reference/engine-api.md](reference/engine-api.md)       | Engine 方法、Host 端口、Kind 接口。                                  |
| [reference/sdk-api.md](reference/sdk-api.md)             | Sdk、高层应用层（实验）、主题控制器、Python SDK。                    |
| [reference/protocol.md](reference/protocol.md)           | 入站 / 出站消息与错误码。                                            |
| [reference/transport.md](reference/transport.md)         | 传输分层：适配器职责、TransportSocket、WebSocket / SSE+POST。        |
| [reference/slot.md](reference/slot.md)                   | `slot` 节点布局字段及其 CSS 对应关系；字段以协议类型和 schema 为准。 |
| [reference/kinds.md](reference/kinds.md)                 | 核心与基础组件分层、契约生成、加 kind 的步骤。                       |
| [reference/events.md](reference/events.md)               | 事件名、payload 字段、传播与冒泡语义。                               |
| [reference/accessibility.md](reference/accessibility.md) | DOM id、可访问名称、焦点与模态生命周期。                             |
| [reference/responsive.md](reference/responsive.md)       | 响应式的职责划分、断点、视口协议、容器查询、移动端基线。             |

### design/ — 设计与取舍

| 文档                                                           | 内容                                                                  |
| -------------------------------------------------------------- | --------------------------------------------------------------------- |
| [design/engine-core.md](design/engine-core.md)                 | 骨架树、页面位置、换页时 DOM 怎么处理。                               |
| [design/one-representation.md](design/one-representation.md)   | 为什么只保留树与 DOM 两个表示。                                       |
| [design/update-and-fallback.md](design/update-and-fallback.md) | 四种更新的优先级、失败回退与可观测性。                                |
| [design/data-shape.md](design/data-shape.md)                   | 数组与 map 数据形态的更新成本。                                       |
| [design/windowing.md](design/windowing.md)                     | 窗口化的分工、限制与变高行的替代方案。                                |
| [design/long-task.md](design/long-task.md)                     | 大树装载的分块调度，以及仍未解决的部分。                              |
| [design/sdk-and-loop.md](design/sdk-and-loop.md)               | SDK 的职责边界、一次交互的完整链路。                                  |
| [design/remote.md](design/remote.md)                           | 服务端 SDK 加浏览器引擎的远程驱动。                                   |
| [design/tech-stack.md](design/tech-stack.md)                   | 依赖边界：借什么、写什么、为什么。                                    |
| [design/first-paint.md](design/first-paint.md)                 | 首屏优化的设计稿，未实现。                                            |
| [design/ssr.md](design/ssr.md)                                 | SSR 与单一表示的边界，第一阶段已落地。                                |
| [design/hydration.md](design/hydration.md)                     | Hydration：认领服务端 DOM 的边界、状态保留、fault/回退与限制。        |
| [reference/static-tree.md](reference/static-tree.md)           | 构建期静态 tree：buildStaticTree、validateTreeDocument 与稳定性边界。 |

### process/ — 流程与约定

| 文档                                     | 内容                                                     |
| ---------------------------------------- | -------------------------------------------------------- |
| [process/writing.md](process/writing.md) | 内部文档的写作规则：类型、位置、长度、语气、单一事实源。 |
| [process/testing.md](process/testing.md) | 测试分层、命令、覆盖率口径、样本与 CI。                  |
| [process/release.md](process/release.md) | 包与版本、发布前检查、自动发布与发布后验证。             |

### history/ — 历史记录

| 文档                                                                     | 内容                                       |
| ------------------------------------------------------------------------ | ------------------------------------------ |
| [history/pitfalls.md](history/pitfalls.md)                               | 前人踩过的坑，以及我们自己踩过并修掉的坑。 |
| [history/backlog-archive.md](history/backlog-archive.md)                 | 已完成的待办与验收记录，只是历史。         |
| [history/dogfood-0.1.0-alpha.md](history/dogfood-0.1.0-alpha.md)         | 0.1.0-alpha 的外部 dogfood 记录与回填。    |
| [history/releases/v0.1.0-alpha.md](history/releases/v0.1.0-alpha.md)     | 首个公开 alpha 的发布说明。                |
| [history/releases/v0.1.0-alpha.2.md](history/releases/v0.1.0-alpha.2.md) | 0.1.0-alpha.2 的发布说明。                 |
| [history/releases/v0.1.0-alpha.3.md](history/releases/v0.1.0-alpha.3.md) | 0.1.0-alpha.3 的发布说明。                 |

### skills/ — 给外部 AI 的 Skill

| 文档                                                                                                             | 内容                                                         |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| [skills/nlframework/SKILL.md](skills/nlframework/SKILL.md)                                                       | 外部 AI 的入口：先读哪篇、共同心智、kind 速查与常见坑。      |
| [skills/nlframework/references/javascript-typescript.md](skills/nlframework/references/javascript-typescript.md) | 篇章 1：JavaScript / TypeScript 用法（同一个 SDK，不拆章）。 |
| [skills/nlframework/references/python.md](skills/nlframework/references/python.md)                               | 篇章 2：Python 服务端用法与已知限制。                        |

这份是给仓库外的 AI 消费者用的（随 `docs/` 分发），不是仓库内部 agent 的 `.agents/skills/` 指南。JS 与 TS 共用一个 SDK，因此只有两个篇章。

历史文档只用于了解背景，不能当作现在的契约；和现状冲突时，以 [status.md](status.md) 和 reference/ 为准。

## 维护约定

- 新增文档之前先看能不能并入已有文档；确需新文件，放进对应目录并在本页登记。
- 能力状态只写 [status.md](status.md)，队列只写 [backlog.md](backlog.md)，字段和消息契约只写 reference/。
- reference/、design/、process/ 里不写 backlog 编号，也不写“以后会做”的清单；计划和缺口统一由 backlog 管理。
- 行为描述要对得上代码或测试；改了行为，就在同一次改动里更新对应文档和 status。
- 过时内容移进 history/，不要继续留在现状文档里，也不要悄悄删掉证据。
- 写法细则见 [process/writing.md](process/writing.md)；改完跑 `npm run check:docs`。
