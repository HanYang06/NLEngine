# 现状：能力、证据与缺口

**最后核对**：2026-12-15；状态随每项 backlog 提交更新。

这份表是**唯一的状态来源**：怎么用看 [README](../README.md)，接下来做什么看 [backlog.md](backlog.md)，文档目录见 [docs 索引](README.md)。

## 状态记号

| 记号 | 含义                               | 要求                             |
| ---- | ---------------------------------- | -------------------------------- |
| ✅   | 已实现，且有自动化验证             | 证据必须给出测试文件或端到端脚本 |
| 🟡   | 已实现，但无自动化验证，或验证不足 | 说明缺哪一块                     |
| ⬜   | 未实现                             | 指向 backlog 条目                |
| 📐   | 设计稿，未落地                     | 指向设计文档                     |
| ⚠️   | 已知缺陷：能用，但会以错误方式工作 | 必须带 backlog 编号              |

证据写法：能自动验证的写测试文件或脚本路径；只有设计意图的写设计文档；没有的写 `—`。

## 引擎（`packages/engine`）

| 能力                                                                               | 状态 | 证据                                                                                                                                                                             | 缺口                                                        |
| ---------------------------------------------------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 整树装载 `install`                                                                 | ✅   | `packages/engine/test/engine.test.ts`（装载）                                                                                                                                    | —                                                           |
| 分块装载 `installChunked`                                                          | ✅   | `packages/engine/test/engine.test.ts`（分块装载）、`tools/verify.mjs`（`apps/demo/chunked.html` 真浏览器对比）                                                                   | —                                                           |
| 单节点 `patch`                                                                     | ✅   | `packages/engine/test/engine.test.ts`（单节点更新）、`packages/engine/test/contract.test.ts`（类型/结构字段）、`packages/engine/test/atomic.test.ts`（拒绝不改状态）             | —                                                           |
| 局部树 `replace`                                                                   | ✅   | `packages/engine/test/engine.test.ts`（局部树更新）、`packages/engine/test/invariants.test.ts`（bind/collection 索引与借用 id 拒绝）                                             | —                                                           |
| 数据更新 `applyData`（数组 / map / select / 嵌套集合）                             | ✅   | `packages/engine/test/engine.test.ts`（数据更新、map 形态、select、嵌套集合）、`packages/engine/test/invariants.test.ts`（key 校验与原子拒绝）                                   | —                                                           |
| 换页 `activate`（收起来、上限、焦点、滚动）                                        | ✅   | `packages/engine/test/engine.test.ts`（路由、换页保住状态）、`packages/engine/test/focus.test.ts`（checkbox 内部焦点）                                                           | —                                                           |
| 焦点与可编程命令                                                                   | ✅   | `packages/engine/test/focus.test.ts`、`tools/verify-foundation.mjs`（换页内部焦点、嵌套模态、focus/scrollTo）                                                                    | —                                                           |
| 重排只搬该搬的（LIS）                                                              | ✅   | `packages/engine/test/engine.test.ts`（重排只搬该搬的）                                                                                                                          | —                                                           |
| 事件委托与冒泡                                                                     | ✅   | `packages/engine/test/protocol.test.ts`（完整冒泡）、`packages/engine/test/engine.test.ts`（事件扩展）、`packages/engine/test/events.test.ts`（事件名表、payload、stop/prevent） | enter/leave 误走祖先派发（P9-02）；`on` 类型未收窄（P9-08） |
| `on` 的 `{ action, prevent }` 形式                                                 | ✅   | `packages/engine/test/engine.test.ts`（对象形式与祖先 prevent）、`tools/verify.mjs`（prevent 生效）                                                                              | —                                                           |
| 静态 `bind`                                                                        | ✅   | `packages/engine/test/engine.test.ts`（静态 bind）、`packages/engine/test/contract.test.ts`（字段与数据类型校验）                                                                | —                                                           |
| 窗口化 `collection.window`                                                         | ✅   | `packages/engine/test/engine.test.ts`（窗口化、形状与 itemHeight 校验）、`tools/verify.mjs`                                                                                      | 变高行有意不做，见 [windowing.md](design/windowing.md)      |
| 几何回流（滚动）                                                                   | ✅   | `packages/engine/test/engine.test.ts`（几何回流）、`tools/verify.mjs`                                                                                                            | —                                                           |
| 几何回流（尺寸变化）                                                               | ✅   | `tools/verify.mjs`（resize 触发几何重报）                                                                                                                                        | 无单测，靠 e2e                                              |
| 输入法合成期间不写 value                                                           | ✅   | `packages/engine/test/engine.test.ts`（输入法）、`tools/verify.mjs`（真浏览器 composition）                                                                                      | —                                                           |
| 深树（迭代建 / 挂 / 卸，2000 层）                                                  | ✅   | `packages/engine/test/engine.test.ts`（深树）                                                                                                                                    | 默认上限 10000 层，只是数据体检                             |
| 路径与数据结构安全（自有属性、原型保护）                                           | ✅   | `packages/engine/test/safety.test.ts`（读取不走原型、写入/合并拒绝危险路径、data/patch/bind 产生 path fault）                                                                    | —                                                           |
| 结构不变量与集合身份                                                               | ✅   | `packages/engine/test/invariants.test.ts`（索引一致性、replace 簿记、外部 id 拒绝、key/collection 所有权、固定种子序列）                                                         | —                                                           |
| settings 契约校验                                                                  | ✅   | `packages/engine/test/engine.test.ts`（组件契约）、`packages/engine/test/contract.test.ts`、`packages/engine/test/atomic.test.ts`（原子拒绝）                                    | —                                                           |
| 运行时异常隔离                                                                     | ✅   | `packages/engine/test/engine.test.ts`（运行时异常隔离）                                                                                                                          | —                                                           |
| 卸载钩子 `destroy`                                                                 | ✅   | `packages/engine/test/kind.test.ts`（重新 install 时先卸载）、`packages/engine/test/engine.test.ts`（运行时异常隔离）                                                            | —                                                           |
| 子节点顺序语义                                                                     | ✅   | `packages/engine/test/engine.test.ts`（顺序语义）、`packages/sdk-ts/test/sdk.test.ts`（节点顺序）                                                                                | —                                                           |
| 死字段（`emit` / `source` / `ledger` / `unimplemented` / `partial`）与声明字段行为 | ✅   | `packages/engine/test/schema.test.ts`（SDK 文档过 schema）、`packages/engine/test/contract.test.ts`（字段行为矩阵；`app.name/version` 已删除）                                   | —                                                           |
| 盒模型 `slot`（size / min / max / padding / margin / gap / overflow / flex）       | ✅   | `packages/engine/test/layout.test.ts`、`packages/engine/test/grid.test.ts`、`tools/verify-responsive.mjs`、`tools/verify-foundation.mjs`（真实计算样式）                         | —                                                           |
| 视口回传 `reportViewport`                                                          | ✅   | `packages/engine/test/engine.test.ts`（视口回流）、`tools/verify-remote.mjs`（服务端收到视口）                                                                                   | —                                                           |

## 组件契约

| 能力                                                        | 状态 | 证据                                                                                                                                                                                                | 缺口                                                                         |
| ----------------------------------------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 18 个核心 kind（结构 / 内容 / 表单 / 浮层 / 标签页 / grid） | ✅   | `tools/gen-kinds.mjs`、`packages/engine/test/engine.test.ts`（注册表一一对应、表单 kind、modal、tabs）、`packages/engine/test/grid.test.ts`                                                         | —                                                                            |
| 模态（焦点陷阱、焦点归还、背景隔离）                        | ✅   | `packages/engine/test/engine.test.ts`（modal）、`packages/engine/test/focus.test.ts`、`tools/verify.mjs`（inert / 滚动锁 / 关闭恢复）、`tools/verify-foundation.mjs`（初始焦点 / 嵌套栈与逐层恢复） | Esc 仍由应用的 on.keydown 驱动（不是隐式行为）                               |
| 标签页（roving tabindex、方向键漫游、自动激活）             | ✅   | `packages/engine/test/engine.test.ts`（tabs）、`tools/verify.mjs`（4 项标签页键盘检查）                                                                                                             | —                                                                            |
| 4 个基础 kind（card / item / panel / split）                | ✅   | `packages/components-basic/src/generated/kinds.ts`、`packages/engine/test/engine.test.ts`（基础组件包与 basic 段一一对应）                                                                          | —                                                                            |
| 业务 kind 在 SDK 侧可达                                     | ✅   | `packages/sdk-ts/test/sdk.test.ts`（基础组件包的 kind 也有带类型的方法）                                                                                                                            | —                                                                            |
| 契约只有一个来源                                            | ✅   | `schema/tree/kinds.json` → `tools/gen-kinds.mjs`（四份产物）                                                                                                                                        | —                                                                            |
| 内容与表单第一批（image / link / radio / spinner）          | ✅   | `packages/engine/test/engine.test.ts`（组件第一批）、`tools/verify-gallery.mjs`                                                                                                                     | image 无 srcset/loading 等字段（P9-03）；文本 kind 无 heading level（P9-04） |
| 表单 `disabled` 与 `input.type`                             | ✅   | `packages/engine/test/engine.test.ts`（组件第一批）                                                                                                                                                 | —                                                                            |
| 表单事件与选项复用                                          | ✅   | `packages/engine/test/engine.test.ts`、`packages/engine/test/events.test.ts`、`tools/verify-foundation.mjs`（checked、radio 复用与焦点）                                                            | —                                                                            |
| 组件第二批（table / date / popover / drawer / toast）       | ⬜   | —                                                                                                                                                                                                   | P4-08                                                                        |

## 无障碍

| 能力                                                                            | 状态 | 证据                                                                                                 | 缺口                                                                                                        |
| ------------------------------------------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| a11y 属性与关联（role / label / description / labelledBy / describedBy / live） | ✅   | `packages/engine/test/a11y.test.ts`、`tools/verify-foundation.mjs`（可访问名称查询、axe 0 critical） | 缺 level / expanded / controls / current / hasPopup / invalid 等字段（P9-04..P9-06）；真机走查未做（P4-09） |
| 模态与标签页的语义角色                                                          | ✅   | `tools/verify.mjs`（role / aria-modal / aria-selected）                                              | —                                                                                                           |

## 协议与版本

| 能力                                                                                                | 状态 | 证据                                                                                                                   | 缺口             |
| --------------------------------------------------------------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------- | ---------------- |
| 上行消息（install / insert / replace / move / patch / remove / data / activate / focus / scrollTo） | ✅   | `packages/engine/test/protocol.test.ts`、`packages/engine/test/focus.test.ts`                                          | —                |
| 6 条下行消息（version / event / fault / resync / geometry / viewport）                              | ✅   | `packages/engine/test/engine.test.ts`（事件从引擎推回去、版本、视口）                                                  | —                |
| `base` 版本校验与 resync                                                                            | ✅   | `packages/engine/test/engine.test.ts`（版本对不上就要求重发）                                                          | —                |
| 消息预检与原子拒绝                                                                                  | ✅   | `packages/engine/test/atomic.test.ts`（非法 install/patch/insert/remove/move/data 整条拒绝，resync，后续合法更新成功） | —                |
| 客户端基版本推进                                                                                    | ✅   | `packages/sdk-ts/test/sdk.test.ts`（异步通道连发多条不会 stale、resync 以引擎为准）                                    | —                |
| 回退与错误计数                                                                                      | ✅   | `packages/engine/test/engine.test.ts`（计数与回退可观测性）、`tools/verify.mjs`（状态栏显示）                          | 告警阈值留给应用 |

## SDK 低层（`packages/sdk-ts`）

| 能力                                                | 状态 | 证据                                                                                                                       | 缺口 |
| --------------------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------- | ---- |
| 造节点 / 契约字段平铺 / 越界报错                    | ✅   | `packages/sdk-ts/test/sdk.test.ts`                                                                                         | —    |
| `document` / `windowSlice`                          | ✅   | `packages/sdk-ts/test/sdk.test.ts`                                                                                         | —    |
| 消息发送（带 base、move 带 before、focus/scrollTo） | ✅   | `packages/sdk-ts/test/sdk.test.ts`、`packages/sdk-ts/test/message-commands.test.ts`                                        | —    |
| 收 event / fault / resync / geometry                | ✅   | `packages/sdk-ts/test/sdk.test.ts`、`packages/sdk-ts/test/handle.test.ts`                                                  | —    |
| 视口订阅 `onViewport` / 断点常量                    | ✅   | `packages/sdk-ts/test/viewport.test.ts`、`packages/sdk-ts/test/responsive.test.ts`                                         | —    |
| 独立传输通道                                        | ✅   | `packages/engine/test/transport.test.ts`、`packages/sdk-ts/test/transport.test.ts`（attachEngine / attachSdk / reconnect） | —    |

## 高层应用层（实验，`packages/sdk-ts` 的 `handle/ui/app/layout`）

| 能力                                                                       | 状态 | 证据                                                                                                     | 缺口                                                                          |
| -------------------------------------------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Handle 结构操作（add / insertBefore / remove / moveTo / clone / set / on） | ✅   | `packages/sdk-ts/test/handle.test.ts`                                                                    | —                                                                             |
| 挂载后结构变化实时同步到引擎                                               | ✅   | `packages/sdk-ts/test/handle.test.ts`                                                                    | —                                                                             |
| Ui 挂载与 resync 自动重装                                                  | ✅   | `packages/sdk-ts/test/handle.test.ts`（dispose 后不再响应 resync）                                       | —                                                                             |
| 组件工厂 / registry / installPackage                                       | ✅   | `packages/sdk-ts/test/layout.test.ts`                                                                    | —                                                                             |
| App / Router 路由                                                          | ✅   | `packages/sdk-ts/test/app.test.ts`（换页走引擎分页、共享组件连续导航、元素复用与焦点）                   | 不是浏览器路由：不接 URL/history、文档头、切页滚动/焦点（P9-12..P9-15，受阻） |
| `Handle.set` 语义                                                          | ✅   | `packages/sdk-ts/test/handle.test.ts`（set 展开成点号 patch、非法字段 fault）                            | —                                                                             |
| 生命周期                                                                   | ✅   | `packages/sdk-ts/test/handle.test.ts`、`packages/sdk-ts/test/sdk.test.ts`（onX 退订、offX、Ui.dispose）  | —                                                                             |
| 布局组件的 CSS 契约                                                        | ✅   | `packages/sdk-ts/test/layout.test.ts`（类名不撞、走 token）                                              | —                                                                             |
| 被真实 app 使用                                                            | ✅   | `apps/notes/main.js`、`tools/verify-notes.mjs`；`apps/responsive/main.js`、`tools/verify-responsive.mjs` | —                                                                             |

## 样式与主题

| 能力                                      | 状态 | 证据                                                                                                  | 缺口                                                   |
| ----------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| 核心 kind 的基础样式                      | ✅   | `packages/engine/styles/base.css`、`tools/verify.mjs`                                                 | —                                                      |
| 基础组件样式                              | 🟡   | `packages/components-basic/styles/basic.css`                                                          | 无视觉回归断言                                         |
| 主题切换（link 交换、持久化、防抖、竞态） | ✅   | `packages/theme/test/dom.test.ts`（假 document 驱动加载/失败/竞态/preload）、`tools/verify-theme.mjs` | 假 document 而不是 jsdom，只覆盖 controller 用到的 API |
| 主题 token 一致性                         | ✅   | `tools/check-themes.mjs`、`packages/sdk-ts/test/layout.test.ts`（布局包使用侧断言）                   | 其它样式包仍靠约定                                     |

## 响应式与多端

| 能力                                             | 状态 | 证据                                                                                                                                            | 缺口                  |
| ------------------------------------------------ | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| 断点常量与 CSS 同步（sm < 640 / md / lg ≥ 1024） | ✅   | `packages/sdk-ts/test/responsive.test.ts`、`packages/sdk-ts/src/breakpoints.ts`                                                                 | —                     |
| 视口回传与远程使用                               | ✅   | `packages/engine/test/engine.test.ts`（视口回流）、`tools/verify-remote.mjs`（服务端收到视口）                                                  | —                     |
| 页面骨架断点（手机上下堆叠）                     | ✅   | `packages/sdk-ts/styles/layout.css`、`tools/verify-responsive.mjs`                                                                              | —                     |
| 容器查询口径（`.nl-cq` opt-in）                  | ✅   | `packages/engine/styles/base.css`、`tools/verify-responsive.mjs`                                                                                | 需显式加 class        |
| 移动端基线（hover / coarse / dvh / safe-area）   | ✅   | `packages/engine/styles/base.css`、`packages/sdk-ts/test/responsive.test.ts`（CSS 契约）                                                        | 真机走查未做（P4-09） |
| 三档视口端到端（390 / 900 / 1180）               | ✅   | `tools/verify-responsive.mjs`                                                                                                                   | —                     |
| 核心 grid 与定位原语                             | ✅   | `packages/engine/test/grid.test.ts`、`packages/sdk-ts/test/layout.test.ts`、`tools/verify-foundation.mjs`（CSS Grid auto-fill、跨列、定位层叠） | —                     |
| RTL / 书写方向                                   | ⬜   | —                                                                                                                                               | P4-07                 |
| 真机走查与 axe 审计                              | ⬜   | —                                                                                                                                               | P4-09                 |

## 跨语言

| 能力                      | 状态 | 证据                                                                                                       | 缺口                                                     |
| ------------------------- | ---- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Python 造树 → JS 引擎渲染 | ✅   | `tools/verify-py.mjs`                                                                                      | —                                                        |
| 两边窗口切片规则一致      | ✅   | `tools/verify-py.mjs`                                                                                      | —                                                        |
| Python 方法覆盖           | 🟡   | `packages/sdk-py/src/nl_sdk/__init__.py`                                                                   | 无 `stack`、无 per-kind 构建器；暂缓，等单独的针对性设计 |
| Python 包结构             | ✅   | `packages/sdk-py/pyproject.toml`、`packages/sdk-py/README.md`、`tools/verify-py.mjs`（包可导入、版本一致） | —                                                        |
| Python SDK 单测           | ✅   | `packages/sdk-py/test_sdk.py`、`tools/test-py.mjs`                                                         | 仍无 `stack` / per-kind 构建器                           |

## 应用与验收

| 能力                                                      | 状态 | 证据                                                                              | 缺口                           |
| --------------------------------------------------------- | ---- | --------------------------------------------------------------------------------- | ------------------------------ |
| e2e 稳定性（条件等待，不靠固定 sleep）                    | ✅   | `tools/e2e.mjs`（统一 harness）、`npm run verify:all`、连跑 5 次全绿              | —                              |
| demo（四种更新、换页、数据、窗口化、replace/remove/move） | ✅   | `tools/verify.mjs`                                                                | —                              |
| 远程驱动（Node SDK ↔ 浏览器引擎）                         | ✅   | `tools/verify-remote.mjs`（含断线重连）                                           | —                              |
| 组件展台 gallery                                          | ✅   | `apps/gallery/main.js`（走 SDK 构建）、`tools/verify-gallery.mjs`（空页面会失败） | —                              |
| 响应式示例（三档视口 / 容器查询 / 盒模型）                | ✅   | `apps/responsive/main.js`、`tools/verify-responsive.mjs`                          | —                              |
| 性能基准                                                  | ✅   | `tools/bench.mjs`（热身 + 7 次中位数 + 机器信息；出现 fault 直接失败）            | 数字随机器变化，只作数量级参考 |

## 工具链与工程

| 能力                                 | 状态 | 证据                                                                          | 缺口                                              |
| ------------------------------------ | ---- | ----------------------------------------------------------------------------- | ------------------------------------------------- |
| 构建 / 类型检查 / 单测 / lint / 格式 | ✅   | `package.json`（`tsc -b`、`clean`、`check`）                                  | —                                                 |
| 单测与构建解耦                       | ✅   | `vitest.config.ts`、`tsconfig.test.base.json`                                 | —                                                 |
| 严格类型与异步 lint                  | ✅   | `tsconfig.base.json`、`eslint.config.js`                                      | —                                                 |
| 公共 API 快照                        | ✅   | `api/*.txt`、`tools/check-api.mjs`、`docs/reference/api.md`                   | 只锁导出名，不锁签名                              |
| 包清单与静态路径                     | ✅   | `tools/check-packages.mjs`、`tools/safe-path.mjs`                             | —                                                 |
| 质量门自测                           | ✅   | `tools/test/check-docs.test.mjs`、`check-themes.test.mjs`                     | —                                                 |
| 覆盖率门槛                           | ✅   | `vitest.config.ts`、`npm run test:coverage`                                   | `host-dom` 单测未覆盖，靠 e2e 证明                |
| schema 样本清单                      | ✅   | `packages/engine/test/samples.test.ts`、`schema/tree/invalid/manifest.json`   | —                                                 |
| 页面非法状态校验                     | ✅   | `packages/engine/src/engine.ts`、`packages/engine/test/engine.test.ts`        | —                                                 |
| 契约生成                             | ✅   | `tools/gen-kinds.mjs`、`tools/check-generated.mjs`                            | —                                                 |
| CI：unit（Linux/Windows）            | ✅   | `.github/workflows/ci.yml`（Node 22/24 矩阵，不 build）                       | —                                                 |
| CI：check（Linux）                   | ✅   | `.github/workflows/ci.yml`（check:ci + Python + audit critical + 覆盖率）     | —                                                 |
| CI：e2e（Windows + Linux）           | ✅   | `.github/workflows/ci.yml`（Edge / Chrome，verify:all）                       | —                                                 |
| CI 失败产物                          | ✅   | `.github/workflows/ci.yml`（coverage、截图、test-results）                    | —                                                 |
| 依赖卫生                             | ✅   | `vitest` 4.1.11、`.github/dependabot.yml`、`npm audit --audit-level=critical` | 仍有 dev 依赖的 moderate 告警                     |
| 工作区卫生                           | ✅   | `.gitignore`、`git status`                                                    | —                                                 |
| 跨平台运行端到端                     | ✅   | `tools/browser.mjs`（NL_BROWSER + Win/macOS/Linux 路径）                      | 跨浏览器仅覆盖 Chrome / Edge，无 Firefox / WebKit |

## 发布与脚手架

| 能力                                                  | 状态 | 证据                                                                                                                                                                                                                                                                                                                                                                                                   | 缺口                                                                   |
| ----------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| MIT 许可与包许可字段                                  | ✅   | `LICENSE`、各包 `LICENSE`、`packages/engine/package.json`（`license: MIT`）、`tools/check-packages.mjs`                                                                                                                                                                                                                                                                                                | —                                                                      |
| `0.1.0-alpha` 发布元数据与 tarball                    | ✅   | `tools/verify-pack.mjs` → `npm run verify:pack`（npm pack → 干净工程离线安装 → import / 类型 / CSS 导出）                                                                                                                                                                                                                                                                                              | —                                                                      |
| npm 脚手架 Vite 模板（js / ts）                       | ✅   | `tools/verify-scaffold.mjs` → `npm run verify:scaffold`（tarball 安装 create 包 → npm exec 生成 js/ts 工程 → 安装 → build（ts 含 `tsc --noEmit`）→ 真浏览器添加/清空）                                                                                                                                                                                                                                 | —                                                                      |
| npm 发布 0.1.0-alpha                                  | ✅   | `npm view @hanyang06/engine@0.1.0-alpha` 等六个包可查（`alpha` 与 `latest` 都指向该版本）；用 `npm create nlframework@latest` 在仓库外安装验证                                                                                                                                                                                                                                                         | —                                                                      |
| 外部 dogfood 项目                                     | ✅   | `docs/history/dogfood-0.1.0-alpha.md`（仓库外 `NLFramework-web`：只装 npm 上的 `@hanyang06/*`；`npm run build` + `npm run smoke` ALL PASS：集合/输入/筛选/换页/主题/元素复用/fault 0）                                                                                                                                                                                                                 | 外部项目发现的问题见 P7-01                                             |
| 自动发布（tag → GitHub Actions → Trusted Publishing） | ✅   | GitHub Actions Release run 49349382317（tag v0.1.0-alpha.2）success：核对 tag → npm ci → check → verify:pack → verify:scaffold → OIDC 按依赖顺序发布六个包；npm view 六包 0.1.0-alpha.2 可查，`latest` 指向它；`tools/test/check-release.test.mjs` 覆盖版本检查                                                                                                                                        | —                                                                      |
| 脚手架交互式提示与 --name                             | ✅   | `packages/create-nlframework/test/scaffold.test.ts`（`promptForOptions` / `--name` 单测）、`tools/verify-scaffold.mjs`（`--name` 与非交互双模板）、终端里实测目录/模板/非法目录名提示                                                                                                                                                                                                                  | —                                                                      |
| GitHub Release / 仓库侧                               | ✅   | 两个 tag 有 GitHub Release（prerelease）；`.github/workflows/release.yml` 发布成功后 `tools/create-github-release.mjs` 自动创建；仓库 description/topics、README 徽章；GitHub community profile 100%；main 保护要求 6 个 CI 检查（strict）、禁强推/删除；允许真实 merge commit（2026-12-15 已关闭线性历史，GitHub API 核对 `required_linear_history.enabled=false`；admin 可绕过）；私密漏洞报告已开启 | 暂无 homepage 网站                                                     |
| GitHub Packages（npm registry）                       | ✅   | Release workflow run 49354232003 的「发布到 GitHub Packages」success；日志「GitHub Packages 发布完成：5 个包 @0.1.0-alpha.2」；仓库 Packages 页 `/HanYang06/NLFramework/pkgs/npm/engine` 可访问                                                                                                                                                                                                        | 只同步五个 scoped 运行时包；`create-nlframework` 是 unscoped，仅 npmjs |
