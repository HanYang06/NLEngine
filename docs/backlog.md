# 待办与验收

这里只保留还没做完的事。已完成项和验收记录在 [history/backlog-archive.md](history/backlog-archive.md)，只是历史，不是当前队列。

当前按两个阶段推进：**第一阶段清空本表全部内部事项**（不再有暂缓项或等点头的项）；**第二阶段**再处理 GitHub 上未入表的 issues。

## 怎么用这份账

1. **从上往下做。** 表按「好干 → 难干、无依赖 → 有依赖」排；先做第一行，不用再问作者先做哪条。开工把状态改成 `进行`；做完就归档，再看下一行。
2. **编号不是优先级。** `P9-17` 这类编号是 2026-12-13 起旧记账留下的历史引用（P = 第几批），不是优先级、风险或事故等级。分组说明大多随归档丢失，编号只用来对提交和归档；不要新造 P 编号，新事项直接写清事项并链接来源 issue。
3. 每条必须写清验收：一个测试文件加用例名，或一条可执行的命令。
4. 做完：更新 [status.md](status.md) 对应行，把这一行移到 [history/backlog-archive.md](history/backlog-archive.md) 并标 `完成`，提交中文 conventional commit。
5. 只有外部条件卡住才标 `受阻`，写一句具体卡点；不把未做项标成暂缓。
6. 本表只放 `未做` / `进行` / `受阻` 三种状态；完成项不留在本表。
7. 新发现写进本表；编号引用已有记录或 GitHub issue，不复用、不改已归档编号。

## 当前未完成

| 编号  | 问题                                                                                                                                                          | 证据                                                                                                                                                | 验收                                                                                                                                                                                            | 状态 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| P7-01 | 集合实例的事件没有条目身份：`change` / `click` 只给 `nodeId` / `targetId`，实例 id 是随机的；应用只能拿绑定字段（如 label）去反查条目，同名或没绑定就定位不到 | `packages/protocol/src/index.ts`（EventMessage）、`packages/engine/src/engine.ts`（instantiate / cloneNode）、`docs/history/dogfood-0.1.0-alpha.md` | 集合实例冒出的 event 带稳定的条目 key（以及集合节点 id）并有单测证明：数据重排后同一条目的事件仍是同一个 key；`docs/reference/events.md` 与 TS/Python 协议类型同步                              | 未做 |
| P8-03 | 使用者要装五个运行时包才能用框架（用户 2026-12-15 提出）；还没有聚合安装入口                                                                                  | `packages/`、`docs/process/release.md`                                                                                                              | 实现一个聚合安装入口（例如只 re-export 的包），让一次安装就能拿到运行时依赖且不破坏现有包边界；README 与发布检查同步，并用打包/安装验收证明                                                     | 未做 |
| P9-15 | App 没有初始路由；goPath 未匹配静默 fallback（GitHub #33）                                                                                                    | `packages/sdk-ts/src/app.ts`                                                                                                                        | `createApp` 支持 `initial` 或 `start()`，构造后首屏非空；`goPath` 未匹配返回明确 matched/notFound 信号，不静默 fallback；`packages/sdk-ts/test/app.test.ts` 与 `docs/reference/sdk-api.md` 覆盖 | 未做 |
| P9-12 | App/Router 不接浏览器历史（GitHub #30）                                                                                                                       | `docs/reference/sdk-api.md`                                                                                                                         | 可选的浏览器 history 集成：`go` 写入 URL，监听 `popstate` / `hashchange`，解析初始 URL，Back/Forward 与刷新能恢复页面；有单测和真浏览器覆盖，文档写清适配层位置与启用方式                       | 未做 |
| P9-13 | 路由层没有文档头/元数据 API（GitHub #31）                                                                                                                     | `docs/reference/sdk-api.md`                                                                                                                         | 路由可声明 title / description 等文档头元数据；切页时由 DOM 侧适配器同步 `document.title` 与 meta，回退同样生效；有测试，SDK 不直接碰 DOM                                                       | 未做 |
| P9-14 | 路由切换不管理滚动/焦点/读屏播报（GitHub #32）                                                                                                                | `docs/reference/sdk-api.md`                                                                                                                         | 路由切换可选：窗口滚到顶部、焦点落到新页主内容/标题、读屏有变更播报（Router 策略或官方 helper）；真浏览器覆盖滚动、焦点与 aria-live                                                             | 未做 |
| P4-07 | RTL / 书写方向完全没做                                                                                                                                        | —                                                                                                                                                   | 根节点 `dir` 落成属性；`tools/verify-responsive.mjs` 增加一条 RTL 断言                                                                                                                          | 未做 |
| P6-07 | Python SDK 可发布状态未收口（原 P4-11 的 Python 部分）                                                                                                        | `packages/sdk-py/pyproject.toml`                                                                                                                    | Python SDK 到可发布状态：元数据/依赖与实际一致，干净环境能构建并安装 wheel；README 写清安装、版本、许可证；补齐 `stack` 与 per-kind 构建器；`npm run verify:py` 与 CI 覆盖                      | 未做 |
| P4-08 | 组件第二批未做：table / date / popover / drawer / toast / skeleton                                                                                            | —                                                                                                                                                   | 每个 kind 有 `packages/engine/test/engine.test.ts` 用例与 gallery 条目                                                                                                                          | 未做 |
| P4-09 | 真机与可访问性没有自动化：pointer: coarse 在 headless 里不可靠，没有 axe                                                                                      | —                                                                                                                                                   | 自动化 a11y 审计（axe 等）覆盖核心页面且 0 critical；记录 iOS Safari / Android Chrome 真机走查结论；补基础组件视觉回归断言                                                                      | 未做 |
| P9-16 | 构建产物正文为空，框架没有 SSR/SEO 路径（GitHub #25）                                                                                                         | `docs/design/ssr.md`                                                                                                                                | 按 `docs/design/ssr.md`：同一 Engine + 服务端 Host 渲染并序列化 HTML，不执行脚本也能读到内容页正文；第一阶段不做 hydration；有可执行示例、测试与文档                                            | 未做 |

## 备注

- 顺序只看好不好做、有没有依赖；不按编号大小，也不把编号开头的数字当严重度。
- 第一阶段包含本表全部 11 条；原先的“受阻/暂缓”都是记账写法，现在全部按表内顺序做。`docs/status.md` 的账外缺口也纳入第一阶段：基础组件视觉回归并入 P4-09，Python 方法覆盖并入 P6-07；Dependabot 自动合并实测、Scorecard 首跑、CodeQL 告警研判另行完成并回填 status。
- 第二阶段处理未入表 GitHub issues：#41–#44（静态 tree、传输解耦、服务端并发基准、hydration）、#45、#26、#39。已对应到本表的 #25、#30–#33 随本表第一阶段完成。
- P9-01..P9-11 来自两个 dogfood 站点（2026-12-15 的 #20–#38）；P9-17 是从 P9-01 顺带发现并已修复归档。
