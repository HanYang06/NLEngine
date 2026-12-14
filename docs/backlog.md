# 待办与验收

这里只保留还没做完的事。已完成项和验收记录在 [history/backlog-archive.md](history/backlog-archive.md)，只是历史，不是当前队列。

## 怎么用这份账

1. 一次只做一条，开工前把状态改成 `进行`。本表没有自动排优先级；先和作者确认当前做哪条。
2. 每条写清验收：一个测试文件加用例名，或一条可执行的命令。
3. 做完：更新 [status.md](status.md) 对应行，把这一行移到 [history/backlog-archive.md](history/backlog-archive.md)，然后提交一次中文 conventional commit（提交信息带编号）。
4. 受阻：状态改 `受阻`，写一句具体的待决问题，再看别的条目。
5. 新发现写进本表并分配新编号；编号不复用。
6. 本表只放 `未做` / `进行` / `受阻` 三种状态。

## 当前未完成

| 编号  | 问题                                                                                                                                                          | 证据                                                                                                                                                | 验收                                                                                                                                                               | 状态 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| P6-07 | Python SDK 可发布状态未收口（原 P4-11 的 Python 部分）                                                                                                        | `packages/sdk-py/pyproject.toml`                                                                                                                    | 用户决定延后：等 0.1.0-alpha 与外部 dogfood 之后再排期，不在本轮验收                                                                                               | 未做 |
| P7-01 | 集合实例的事件没有条目身份：`change` / `click` 只给 `nodeId` / `targetId`，实例 id 是随机的；应用只能拿绑定字段（如 label）去反查条目，同名或没绑定就定位不到 | `packages/protocol/src/index.ts`（EventMessage）、`packages/engine/src/engine.ts`（instantiate / cloneNode）、`docs/history/dogfood-0.1.0-alpha.md` | 集合实例冒出的 event 带稳定的条目 key（以及集合节点 id）并有单测证明：数据重排后同一条目的事件仍是同一个 key；`docs/reference/events.md` 与 TS/Python 协议类型同步 | 未做 |
| P8-03 | 使用者要装五个运行时包才能用框架（用户 2026-12-15 提出）；还没有聚合安装入口                                                                                  | `packages/`、`docs/process/release.md`                                                                                                              | 决定并实现（或明确不做）一个聚合入口（例如只 re-export 的包），让 `npm i` 一行能装全，同时不破坏现有依赖边界；文档写清楚                                           | 未做 |
| P4-07 | RTL / 书写方向完全没做                                                                                                                                        | —                                                                                                                                                   | 根节点 `dir` 落成属性；`tools/verify-responsive.mjs` 增加一条 RTL 断言                                                                                             | 未做 |
| P4-08 | 组件第二批未做：table / date / popover / drawer / toast / skeleton                                                                                            | —                                                                                                                                                   | 每个 kind 有 `packages/engine/test/engine.test.ts` 用例与 gallery 条目                                                                                             | 未做 |
| P4-09 | 真机与可访问性没有自动化：pointer: coarse 在 headless 里不可靠，没有 axe                                                                                      | —                                                                                                                                                   | `docs/reference/responsive.md` 记录 iOS Safari / Android Chrome 走查结论；axe 脚本输出 0 critical                                                                  | 未做 |

## 备注

- P4-07、P4-08、P4-09、P6-07 已暂缓（2026-12-15 的决定：先完成 TS 主体发布；Python SDK、RTL、第二批组件、真机走查之后按需恢复）。
- P7-01、P8-03 尚未排期。

历史上下文见 [history/backlog-archive.md](history/backlog-archive.md)。
