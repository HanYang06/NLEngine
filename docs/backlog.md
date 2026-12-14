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
| P9-01 | 文本型 kind 用 `setText` 写根元素，DOM 的 `textContent` 会静默清空 `link` / `button` / `text` / `tab` 的 layout 子节点（GitHub #36） | `packages/engine/src/kinds.ts`、`docs/reference/kinds.md` | `packages/engine/test/engine.test.ts`：文本 + layout 子节点共存、patch 文本后子节点仍在且元素身份不变；真浏览器断言通过 | 未做 |
| P9-02 | `mouseenter` / `mouseleave` 沿树祖先派发，子节点 leave 会触发父级 handler（GitHub #28） | `packages/engine/src/engine.ts`、`docs/reference/events.md` | `packages/engine/test/events.test.ts`：enter/leave 只触发目标节点、click 仍冒泡；真浏览器 hover 回归通过；文档同步 | 未做 |
| P9-03 | `image` 缺少 `srcset` / `sizes` / `loading` / `fetchPriority` / `decoding` / `width` / `height`，主视觉永远是 lazy（GitHub #20） | `schema/tree/kinds.json`、`packages/engine/src/kinds.ts` | `schema/tree/kinds.json` 新字段 + `npm run gen`；`packages/engine/test/engine.test.ts` 验证默认 lazy 不变、eager/high、srcset/sizes、width/height、patch 清除；`npm run verify:gallery` 通过 | 未做 |
| P9-04 | `text` 没有语义标题；不能设置 `role=heading` 的 `aria-level`（GitHub #22） | `packages/protocol/src/index.ts`、`packages/engine/src/kinds.ts` | `packages/engine/test/a11y.test.ts`：`a11y.role=heading` + `a11y.level` 1–6 落 `aria-level`、越界 fault、patch 更新；`docs/reference/accessibility.md` 示例 | 未做 |
| P9-05 | `A11y` 缺 `aria-expanded` / `aria-controls` / `aria-current` / `aria-haspopup`（GitHub #21） | `packages/protocol/src/index.ts`、`packages/engine/src/validate.ts`、`packages/engine/src/kinds.ts` | `packages/engine/test/a11y.test.ts`：四字段映射、false/undefined 区别、非法值 fault、controls 引用校验 | 未做 |
| P9-06 | `input` / `textarea` / `select` 写不出 name / autocomplete / required / readonly 等原生属性；A11y 没有 invalid（GitHub #37） | `schema/tree/kinds.json`、`packages/engine/src/kinds.ts`、`packages/protocol/src/index.ts` | 新表单字段经 `npm run gen`；`packages/engine/test/engine.test.ts` 与 `a11y.test.ts` 覆盖原生属性、aria-invalid/required、errormessage 引用 | 未做 |
| P9-07 | modal 打开不锁背景滚动、没有 inert 隔离（GitHub #24） | `packages/engine/src/host-dom.ts`、`docs/reference/accessibility.md` | 真浏览器：打开后滚轮不改变 scrollY、背景 inert；关闭恢复；嵌套逐层恢复；原有焦点陷阱不回归 | 未做 |
| P9-08 | `EventPayload` 缺 `relatedTarget`；缺 pointerenter/leave；`on` 的事件名不收窄（GitHub #29） | `packages/protocol/src/index.ts`、`packages/engine/src/host-dom.ts`、`packages/sdk-ts/src/index.ts` | `relatedTargetId` 映射 + `pointerenter/pointerleave` + `on` 收窄到 `EventType`；类型测试与真浏览器 payload 断言通过 | 未做 |
| P9-09 | 自定义 kind 只能强转或手造 `SdkNode`，`sdk.node("video")` 的 SDK 类型不接受；kind 命名错误不给规则（GitHub #23） | `packages/sdk-ts/src/index.ts`、`packages/engine/src/validate.ts` | 公开 `sdk.customNode`（带 settings 类型）可编译、可安装到 Engine；`npm run typecheck` 与测试覆盖；kind 命名 fault 带 `^[a-z][a-z0-9_]*$` | 未做 |
| P9-10 | 高层 `Ui` 的工厂覆盖不全，只能手工 `new Handle`（GitHub #34） | `packages/sdk-ts/src/ui.ts` | 公开 `ui.make(kind, init)` 覆盖全部已知 kind（含 basic）；`packages/sdk-ts/test/ui.test.ts` 用例；`sdk-api.md` 说明 | 未做 |
| P9-11 | `modal` 不处理 Escape（GitHub #38） | `docs/reference/accessibility.md` | 文档已有 Esc 由应用 `on.keydown` 驱动的契约，补一个 `event.value === "Escape"` 的示例；`npm run check:docs` 通过；issue 按 by design 收口 | 未做 |
| P9-12 | App/Router 不接浏览器历史（GitHub #30） | `docs/reference/sdk-api.md` | 受阻：是否给实验层 App/Router 做 history 集成；适配器放 SDK 还是独立浏览器包？ | 受阻 |
| P9-13 | 路由层没有文档头/元数据 API（GitHub #31） | `docs/reference/sdk-api.md` | 受阻：是否把 route title/meta 纳入 PageDefinition 并由宿主适配器写 document.head？ | 受阻 |
| P9-14 | 路由切换不管理滚动/焦点/读屏播报（GitHub #32） | `docs/reference/sdk-api.md` | 受阻：是否给 Router 提供默认/可选的 scroll/focus/announce 策略，还是只给应用 helper？ | 受阻 |
| P9-15 | App 没有初始路由；goPath 未匹配静默 fallback（GitHub #33） | `packages/sdk-ts/src/app.ts` | 受阻：是否改变「createApp 后 outlet 为空」的已测语义，加 `initial` / `start()` 与 matched 信号？ | 受阻 |
| P9-16 | 构建产物正文为空，框架没有 SSR/SEO 路径（GitHub #25） | `docs/design/first-paint.md` | 受阻：接受 CSR-only，还是投入 SSR/SSG/预渲染？采用哪种方案与边界？ | 受阻 |
| P6-07 | Python SDK 可发布状态未收口（原 P4-11 的 Python 部分）                                                                                                        | `packages/sdk-py/pyproject.toml`                                                                                                                    | 用户决定延后：等 0.1.0-alpha 与外部 dogfood 之后再排期，不在本轮验收                                                                                               | 未做 |
| P7-01 | 集合实例的事件没有条目身份：`change` / `click` 只给 `nodeId` / `targetId`，实例 id 是随机的；应用只能拿绑定字段（如 label）去反查条目，同名或没绑定就定位不到 | `packages/protocol/src/index.ts`（EventMessage）、`packages/engine/src/engine.ts`（instantiate / cloneNode）、`docs/history/dogfood-0.1.0-alpha.md` | 集合实例冒出的 event 带稳定的条目 key（以及集合节点 id）并有单测证明：数据重排后同一条目的事件仍是同一个 key；`docs/reference/events.md` 与 TS/Python 协议类型同步 | 未做 |
| P8-03 | 使用者要装五个运行时包才能用框架（用户 2026-12-15 提出）；还没有聚合安装入口                                                                                  | `packages/`、`docs/process/release.md`                                                                                                              | 决定并实现（或明确不做）一个聚合入口（例如只 re-export 的包），让 `npm i` 一行能装全，同时不破坏现有依赖边界；文档写清楚                                           | 未做 |
| P4-07 | RTL / 书写方向完全没做                                                                                                                                        | —                                                                                                                                                   | 根节点 `dir` 落成属性；`tools/verify-responsive.mjs` 增加一条 RTL 断言                                                                                             | 未做 |
| P4-08 | 组件第二批未做：table / date / popover / drawer / toast / skeleton                                                                                            | —                                                                                                                                                   | 每个 kind 有 `packages/engine/test/engine.test.ts` 用例与 gallery 条目                                                                                             | 未做 |
| P4-09 | 真机与可访问性没有自动化：pointer: coarse 在 headless 里不可靠，没有 axe                                                                                      | —                                                                                                                                                   | `docs/reference/responsive.md` 记录 iOS Safari / Android Chrome 走查结论；axe 脚本输出 0 critical                                                                  | 未做 |

## 备注

- P4-07、P4-08、P4-09、P6-07 已暂缓（2026-12-15 的决定：先完成 TS 主体发布；Python SDK、RTL、第二批组件、真机走查之后按需恢复）。
- P7-01、P8-03 尚未排期。
 - P9-01..P9-11 来自两个 dogfood 站点（2026-12-15 的 #20–#38）；P9-12..P9-16 等用户决定：Router 浏览器集成方向（#30–#33）与 SSR/SEO 路线（#25）。

历史上下文见 [history/backlog-archive.md](history/backlog-archive.md)。
