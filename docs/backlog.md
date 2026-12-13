# 待办账

按 `P1 → P2 → P3` 顺序推进：**P1 是地基**（不修就会以错误方式工作），**P2 是功能广度**，**P3 是工程化与验收**。

## 怎么用这份账

1. 每次只做**一条**。顺序默认从上到下；被依赖或受阻的条目跳过，不猜。
2. 每条必须写清「验收」：一个测试文件 + 用例名，或一条命令。
3. 做完：勾状态、更新 [status.md](status.md) 对应行、一次中文 conventional commit（提交信息带编号）。
4. 受阻：状态改 `受阻`，在条目下写一句具体的待决问题，然后跳下一条。
5. 状态只有四种：`未做` / `进行` / `完成` / `受阻`。

## P1 地基

| 编号  | 问题                                                                                                                                                    | 证据                                                             | 验收                                                                                                                                                                                 | 状态 |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- |
| P1-01 | 缺省 `order` 时子节点顺序会变：`install` 按 layout，`replace` 后按 id 重排（实测 A,B → B,A）                                                            | `packages/engine/src/store.ts`、`packages/sdk-ts/src/index.ts`   | `packages/engine/test/engine.test.ts` 新增「无 order 的树在 install / replace / insert / move 后顺序稳定」；`packages/sdk-ts/test/sdk.test.ts` 新增「document 为缺省子节点补 order」 | 完成 |
| P1-02 | 业务 kind 抛错会冲出 `receive`，树留在半更新态                                                                                                          | `packages/engine/src/engine.ts`、`packages/engine/src/render.ts` | `packages/engine/test/engine.test.ts` 新增「kind 抛错只产生 fault(runtime)，其余节点照常，版本不推进」                                                                               | 完成 |
| P1-03 | `install` / `installChunked` 不走 `destroy`，组件资源泄漏                                                                                               | `packages/engine/src/engine.ts`                                  | `packages/engine/test/kind.test.ts` 新增「重新 install 时 destroy 次数正确、destroy 抛错不影响装载」                                                                                 | 完成 |
| P1-04 | 契约 7 vs 11 分裂；`card.title` 静默写成节点字段；SDK 够不到基础 kind                                                                                   | `schema/tree/kinds.json`、`packages/sdk-ts/src/index.ts`         | kinds.json 分 core/basic；生成器产出两套；`packages/engine/test/engine.test.ts` 覆盖 basicKinds；`packages/sdk-ts/test/sdk.test.ts` 覆盖 `sdk.card` 与同名 settings 字段优先         | 完成 |
| P1-05 | 异步通道下连发两条写操作，第二条 base 过期被丢并触发全树重装                                                                                            | `packages/sdk-ts/src/index.ts`、`packages/engine/src/engine.ts`  | `packages/sdk-ts/test/sdk.test.ts` 新增「用异步传输连发两条不产生 stale」                                                                                                            | 完成 |
| P1-06 | `Handle.set` 本地合并、引擎整值替换，且绕过 settings 契约                                                                                               | `packages/sdk-ts/src/handle.ts`、`packages/engine/src/engine.ts` | `packages/sdk-ts/test/handle.test.ts` 新增「set({settings:{text}}) 后 variant 保留」；引擎侧非法字段产生 fault                                                                       | 完成 |
| P1-07 | Router 共享组件二次导航崩；App 不发 `activate`、换页销毁重建                                                                                            | `packages/sdk-ts/src/app.ts`、`packages/sdk-ts/src/ui.ts`        | `packages/sdk-ts/test/app.test.ts` 新增「两页共享组件连续导航两次不崩」「换页走引擎分页：元素复用、焦点保持、stats.created 为 0」                                                    | 完成 |
| P1-08 | Sdk 无 `off`、Ui 无 `dispose`，多 Ui 互相全树重装                                                                                                       | `packages/sdk-ts/src/index.ts`、`packages/sdk-ts/src/ui.ts`      | `packages/sdk-ts/test/handle.test.ts` 新增「dispose 后不再响应 resync」「同一 Sdk 换 Ui 只新 Ui 重装」                                                                               | 完成 |
| P1-09 | 死面与类型漂移：`emit` / `ledger` / `unimplemented` / `partial` / `Engine.resolve` / registry 的 `path`·`preview`；schema 与 TS 的 order、active 不一致 | `packages/protocol/src/index.ts`、`schema/tree/tree.schema.json` | 删除未使用面；`packages/engine/test/schema.test.ts` 新增「SDK 生成的文档能通过 schema」                                                                                              | 完成 |

## P2 功能广度

| 编号  | 问题                                                                                          | 证据                                                                     | 验收                                                                                                                    | 状态 |
| ----- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ---- |
| P2-01 | 缺表单 kind：`textarea` / `checkbox` / `select`                                               | `packages/engine/src/kinds.ts`                                           | 三个 kind 各有 create/update 与单测；gallery 有条目                                                                     | 完成 |
| P2-02 | 无对话框：没有 modal / dialog、焦点陷阱、Esc、遮罩                                            | `—`                                                                      | modal kind + 键盘走查测试 + a11y 角色断言                                                                               | 完成 |
| P2-03 | 无 tabs（roving tabindex）                                                                    | `—`                                                                      | tabs kind + 键盘方向键测试                                                                                              | 完成 |
| P2-04 | 事件只有 7 种，且没有 `preventDefault` 控制                                                   | `packages/engine/src/host-dom.ts`                                        | 补 pointerdown / pointerup / wheel / submit / mouseenter / mouseleave；`Node.on` 支持 `{ action, prevent }`；旧写法兼容 | 完成 |
| P2-05 | a11y 只有 role / label / description                                                          | `packages/engine/src/kinds.ts`                                           | 补 `aria-labelledby` / `aria-describedby` / live region；modal 与 tabs 断言                                             | 完成 |
| P2-06 | 布局包 CSS 未收尾：`nl-card` 与基础包撞名、`--nl-gap` 不在 tokens、`.nl-page__aside` 恒定占位 | `packages/sdk-ts/styles/layout.css`、`packages/theme/styles/tokens.json` | 类名去重或前缀隔离；gap 进 tokens；aside 空时不占位；使用侧有断言                                                       | 完成 |
| P2-07 | map 形态与窗口化不能组合（代码用 `!coll.window` 排除），文档曾写「都行」                      | `packages/engine/src/engine.ts`                                          | 选了「明确报错」：数组 / map 形态的 source 当场 fault（schema 表达不了 source 形状），文档同步；2 条用例                | 完成 |
| P2-08 | 回退不可观测：没有日志、没有计数、没有告警阈值                                                | `docs/update-and-fallback.md`                                            | 引擎暴露 `counters`（messages / faults / resyncs / byCode）；demo 状态栏可见；文档写明回退率                            | 完成 |
| P2-09 | 深树仍是递归挂载                                                                              | `packages/engine/src/render.ts`                                          | 改成迭代；`packages/engine/test/engine.test.ts` 在 2000 层下不爆栈                                                      | 完成 |
| P2-10 | 没有独立传输层：SDK 只能同进程直连，远程样例服务端不处理 resync                               | `packages/sdk-ts/src/index.ts`、`apps/remote/server.mjs`                 | 抽 `attachEngine` / `attachSdk` / `reconnect`；`tools/verify-remote.mjs` 覆盖断开重连一次                               | 完成 |
| P2-11 | 窗口化只支持固定行高，变量行高没有「先量后补」                                                | `docs/windowing.md`                                                      | 记为已知限制：引擎拒绝非正 itemHeight，文档给替代方案                                                                   | 完成 |
| P2-12 | 高层层没有被任何真实 app 用过（dogfood）                                                      | `apps/demo/main.js`                                                      | `apps/notes` 用 `createApp` + `Router` 构建，`npm run verify:notes` 覆盖换页复用、数据增删与绑定                        | 完成 |

## P3 工程化与验收

| 编号  | 问题                                                                 | 证据                                                                                      | 验收                                                                                                          | 状态 |
| ----- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---- |
| P3-01 | 35 个文件在途未提交，新增包未跟踪                                    | `git status`                                                                              | 拆成两个提交收拢在途重构，CI 能看到真实仓库                                                                   | 完成 |
| P3-02 | `__pycache__/*.pyc` 被跟踪                                           | `.gitignore`                                                                              | 加 `__pycache__/` 与 `*.pyc`，`git rm --cached` 并提交                                                        | 完成 |
| P3-03 | `verify-py` 含个人机器路径；Python 未 pin、版本未检查                | `tools/verify-py.mjs`                                                                     | 删个人路径；检查 ≥3.10；CI 加 `actions/setup-python`                                                          | 完成 |
| P3-04 | CI 不检查生成物同步；Linux 不 build；基础组件无单测                  | `.github/workflows/ci.yml`                                                                | `gen` 后 `git diff --exit-code`；Linux 跑 build；`packages/components-basic/test` 有测试                      | 完成 |
| P3-05 | gallery 无断言、文档缺 `active`；demo 未演示 replace / remove / move | `apps/gallery/main.js`、`tools/shot.mjs`                                                  | gallery 走 SDK 构建并补 `active`；新增 smoke（空页面必须失败）；demo 加三条更新演示                           | 完成 |
| P3-06 | 分块装载没有端到端覆盖                                               | `tools/verify.mjs`                                                                        | 新增「大树分块装载后元素数与一次装载一致」                                                                    | 完成 |
| P3-07 | e2e 靠固定 sleep 与魔法数                                            | `tools/verify.mjs`                                                                        | 改为等待具体 DOM/状态；连续 5 次全绿                                                                          | 完成 |
| P3-08 | IME 与 resize 在三个 app 里没接线                                    | `apps/demo/main.js`、`apps/gallery/main.js`、`apps/remote/client.js`                      | 四处 `bindEvents(container, engine, host)` + `observeResize`；e2e 覆盖 composition 与 resize 各一条           | 完成 |
| P3-09 | bench 单次冷测，且「单节点 patch」打的是 column 的非法字段           | `tools/bench.mjs`                                                                         | 改合法 patch；warmup + 7 次取中位数；输出机器信息；文档数字改为参考区间                                       | 完成 |
| P3-10 | 四个验收脚本各自硬编码 Windows 浏览器路径                            | `tools/verify.mjs`、`tools/verify-remote.mjs`、`tools/verify-theme.mjs`、`tools/shot.mjs` | 抽公共定位模块；支持 Linux/macOS 与 `NL_BROWSER`                                                              | 完成 |
| P3-11 | 公开面与发布策略未写清                                               | `README.md`                                                                               | 明确「内部包、不发布 npm」；`private: true` 保持                                                              | 完成 |
| P3-12 | theme 的 DOM 分支（link 交换、preload、竞态）零单测                  | `packages/theme/test/theme.test.ts`                                                       | 用假 document 补 link 交换 / 失败 / 竞态 / preload（不引入 jsdom）；顺带修「早退不推进 generation」的竞态 bug | 完成 |

## P4 工程基础加固

这一轮不加框架功能，只把「记得先跑」变成机器保证。每条都可以单独回滚。

| 编号  | 问题                                                                 | 证据                                                        | 验收                                                                                                | 状态 |
| ----- | -------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---- |
| P4-01 | 单测隐式依赖 `dist/`；构建顺序、清理与生成物漂移检查散在脚本里       | `vitest.config.ts`、`package.json`                          | 删掉 `dist` 后 `npm test` 全绿；`clean + check` 一条命令；`check:generated` 能抓未跟踪生成物        | 完成 |
| P4-02 | 严格 TS 选项、type-aware lint、公共 API 快照、包清单与质量门自测缺位 | `tsconfig.base.json`、`docs/api.md`、`tools/check-docs.mjs` | 收紧编译与 lint；API 快照漂移失败；新增包漏登记失败；坏文档/坏 token 必须让门禁失败                 | 完成 |
| P4-03 | schema 反例样本无入口且已过期；覆盖率无门槛；页面非法状态静默接受    | `schema/tree/invalid/`、`packages/sdk-ts/src/ui.ts`         | 样本由 manifest 驱动；覆盖率有阈值与产物；`mergeData` 有测试；非法 pages/active 记 `fault(page)`    | 完成 |
| P4-04 | e2e 六个脚本各写一套启动/重试/收尾；端口写死；Python SDK 无单测      | `tools/verify*.mjs`、`packages/sdk-py/`                     | 抽公共 harness 与失败截图；端口不冲突；`test:py` 全绿；TS/Python 的 order 规则一致                  | 完成 |
| P4-05 | CI 重复跑测试、无覆盖率/产物/矩阵；依赖有 critical 告警              | `.github/workflows/ci.yml`、`package-lock.json`             | unit/check/e2e 三类 job 与矩阵；失败有产物；`npm audit --audit-level=critical` 通过；文档与状态同步 | 未做 |
