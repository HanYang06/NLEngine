# 待办与验收

这里只保留还没做完的事。已完成项和验收记录在 [history/backlog-archive.md](history/backlog-archive.md)，只是历史，不是当前队列。

## 怎么用这份账

1. **从上往下做。** 表按「好干 → 难干、无依赖 → 有依赖」排；先做第一行，不用再问作者先做哪条。开工把状态改成 `进行`；做完或受阻就更新状态，再看下一行。
2. **编号不是优先级。** `P9-17` 这类编号是 2026-12-13 起旧记账留下的历史引用（P = 第几批），不是优先级、风险或事故等级。分组说明大多随归档丢失，编号只用来对提交和归档；不要新造 P 编号，新事项直接写清事项并链接来源 issue。
3. 每条必须写清验收：一个测试文件加用例名，或一条可执行的命令。
4. 做完：更新 [status.md](status.md) 对应行，把这一行移到 [history/backlog-archive.md](history/backlog-archive.md) 并标 `完成`，提交中文 conventional commit。
5. 受阻写一句具体卡点；暂缓的放表尾，前面的做完再回来。
6. 本表只放 `未做` / `进行` / `受阻` 三种状态；完成项不留在本表。
7. 新发现写进本表；编号引用已有记录或 GitHub issue，不复用、不改已归档编号。

## 当前未完成

| 编号  | 问题                                                                                                                                                          | 证据                                                                                                                                                | 验收                                                                                                                                                               | 状态 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| P9-17 | components-basic 的 card 仍对 container 的 body 调 setText：有 layout 子节点时同样会被清空（P9-01 同类的发现，未单独开 GitHub issue） | `packages/components-basic/src/index.ts`（card）、`packages/components-basic/styles/basic.css`（`:empty`） | `packages/components-basic/test/kinds.test.ts`：card 同时有 `settings.text` 与 layout 子节点，patch text 后子节点仍在且身份不变；真浏览器覆盖；`.nl-card__body:empty` 的隐藏规则保持有效     | 进行 |
| P7-01 | 集合实例的事件没有条目身份：`change` / `click` 只给 `nodeId` / `targetId`，实例 id 是随机的；应用只能拿绑定字段（如 label）去反查条目，同名或没绑定就定位不到 | `packages/protocol/src/index.ts`（EventMessage）、`packages/engine/src/engine.ts`（instantiate / cloneNode）、`docs/history/dogfood-0.1.0-alpha.md` | 集合实例冒出的 event 带稳定的条目 key（以及集合节点 id）并有单测证明：数据重排后同一条目的事件仍是同一个 key；`docs/reference/events.md` 与 TS/Python 协议类型同步 | 未做 |
| P8-03 | 使用者要装五个运行时包才能用框架（用户 2026-12-15 提出）；还没有聚合安装入口                                                                                  | `packages/`、`docs/process/release.md`                                                                                                              | 决定并实现（或明确不做）一个聚合入口（例如只 re-export 的包），让 `npm i` 一行能装全，同时不破坏现有依赖边界；文档写清楚                                           | 未做 |
| P9-12 | App/Router 不接浏览器历史（GitHub #30）                                                                                                                       | `docs/reference/sdk-api.md`                                                                                                                         | 受阻：是否给实验层 App/Router 做 history 集成；适配器放 SDK 还是独立浏览器包？                                                                                     | 受阻 |
| P9-13 | 路由层没有文档头/元数据 API（GitHub #31）                                                                                                                     | `docs/reference/sdk-api.md`                                                                                                                         | 受阻：是否把 route title/meta 纳入 PageDefinition 并由宿主适配器写 document.head？                                                                                 | 受阻 |
| P9-14 | 路由切换不管理滚动/焦点/读屏播报（GitHub #32）                                                                                                                | `docs/reference/sdk-api.md`                                                                                                                         | 受阻：是否给 Router 提供默认/可选的 scroll/focus/announce 策略，还是只给应用 helper？                                                                              | 受阻 |
| P9-15 | App 没有初始路由；goPath 未匹配静默 fallback（GitHub #33）                                                                                                    | `packages/sdk-ts/src/app.ts`                                                                                                                        | 受阻：是否改变「createApp 后 outlet 为空」的已测语义，加 `initial` / `start()` 与 matched 信号？                                                                   | 受阻 |
| P9-16 | 构建产物正文为空，框架没有 SSR/SEO 路径（GitHub #25）                                                                                                         | `docs/design/ssr.md`                                                                                                                                | 受阻：是否接受“同一引擎 + 服务端 Host 生成 DOM，在响应边界序列化 HTML”，第一阶段不做 hydration，只做内容页？                                                       | 受阻 |
| P6-07 | Python SDK 可发布状态未收口（原 P4-11 的 Python 部分）                                                                                                        | `packages/sdk-py/pyproject.toml`                                                                                                                    | 用户决定延后：等 0.1.0-alpha 与外部 dogfood 之后再排期，不在本轮验收                                                                                               | 未做 |
| P4-07 | RTL / 书写方向完全没做                                                                                                                                        | —                                                                                                                                                   | 根节点 `dir` 落成属性；`tools/verify-responsive.mjs` 增加一条 RTL 断言                                                                                             | 未做 |
| P4-08 | 组件第二批未做：table / date / popover / drawer / toast / skeleton                                                                                            | —                                                                                                                                                   | 每个 kind 有 `packages/engine/test/engine.test.ts` 用例与 gallery 条目                                                                                             | 未做 |
| P4-09 | 真机与可访问性没有自动化：pointer: coarse 在 headless 里不可靠，没有 axe                                                                                      | —                                                                                                                                                   | `docs/reference/responsive.md` 记录 iOS Safari / Android Chrome 走查结论；axe 脚本输出 0 critical                                                                  | 未做 |

## 备注

- 顺序只看好不好做、有没有依赖；不按编号大小，也不把编号开头的数字当严重度。
- P4-07、P4-08、P4-09、P6-07 已暂缓（2026-12-15 的决定：先完成 TS 主体发布；Python SDK、RTL、第二批组件、真机走查之后按需恢复）。
- P9-12..P9-16 是 Router 浏览器集成（#30–#33）与 SSR/SEO（#25）的方向项，先放在可做的 P7-01、P8-03 之后；做到时按各自验收直接定方案，不再把方向选择留给作者拍板。
- P9-01..P9-11 来自两个 dogfood 站点（2026-12-15 的 #20–#38）；P9-17 是从 P9-01 顺带发现的 components-basic card 同类问题，未单独开 GitHub issue。
- #41–#44（静态 tree、传输解耦、服务端并发基准、hydration）还没进本表，先在 issue 里保留，轮到当前顺序时再写验收。
