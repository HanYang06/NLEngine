# 测试与验收

这里说明在哪一层测什么、命令怎么跑、失败看哪里。能力状态与证据在 [status.md](../status.md)，待办在 [backlog.md](../backlog.md)。

## 分层

| 层       | 跑在哪                           | 覆盖                                               | 入口                                   |
| -------- | -------------------------------- | -------------------------------------------------- | -------------------------------------- |
| 单测     | Node + 假宿主                    | 引擎语义、SDK、主题控制器、门禁脚本负例            | `npm test`                             |
| 跨语言   | Node + Python                    | Python 造树、消息形状、窗口切片、order 规则        | `npm run test:py`、`npm run verify:py` |
| e2e      | 真浏览器                         | 真实 DOM、焦点、键盘、输入法、滚动、主题、断线重连 | `npm run verify:all`                   |
| 跨浏览器 | Playwright Firefox / WebKit      | 关键路径在 Firefox / WebKit 的回归                 | `npm run verify:browsers`              |
| 设备模拟 | Playwright iPhone / Pixel 描述符 | coarse pointer、触控目标、输入字号、手机断点       | `npm run verify:mobile`                |

单测不依赖 `dist/`：`vitest.config.ts` 把 `@hanyang06/*` 指向源码，`tsconfig.test.base.json` 让测试类型检查也走源码。`apps/*` 与 e2e 直接 import 构建产物，所以要先 `npm run build`。

## 常用命令

- `npm run clean`：删 dist、tsbuildinfo、`coverage/`、`test-results/`。
- `npm run build`：`gen` + `tsc -b`，编译顺序由项目引用决定。
- `npm run check`：build / typecheck / lint / format / themes / docs / api / packages / 覆盖率。
- `npm run check:ci`：clean 后从生成物检查开始跑 `check`。
- `npm test`：单测；`npm run test:coverage` 带 v8 覆盖率与阈值。
- `npm run verify:all`：全部端到端脚本顺序跑（含 a11y、设备模拟、跨浏览器）；`NL_SKIP_PY=1` 跳过 Python。
- `npm run verify:foundation`：基础契约 fixture（载荷、表单焦点、a11y 名称、slot / grid / 定位），并用 dev-only 的 `tools/vendor/axe.min.js` 检查 0 critical。
- `npm run verify:a11y`：foundation / demo / chunked demo / notes / gallery / responsive / remote 七个 app 入口的 axe WCAG 2 A/AA 审计，要求 0 违规。
- `npm run verify:gallery`：组件展台 smoke 之外的 10 个基础组件计算样式回归（边框、圆角、间距、定位、toast 对比色、skeleton 动画等）。
- `npm run verify:browsers`：在 Firefox 与 WebKit 上重跑 `verify.mjs` / `verify-foundation.mjs` / `verify-notes.mjs` / `verify-gallery.mjs` 四条关键路径。可用 `NL_ENGINE=firefox|webkit` 单跑任意 verify 脚本；`NL_FIREFOX` / `NL_WEBKIT` 可指向可执行文件。
- `npm run verify:mobile`：用 Playwright 的 iPhone 13（WebKit）与 Pixel 5（Chromium）设备描述符验证 coarse pointer、44px 触控目标、16px 输入字号、手机断点和无横向溢出。它是模拟，不是物理真机。
- `npm run verify:ssr`：运行 `apps/ssr/build.mjs` 生成静态页；分别用 `javaScriptEnabled: false` 和正常浏览器验证“禁用 JS 有正文、启用 JS 走普通 install 重建”。
- `npm run verify:hydration`：用 SSR 产物验证 `Engine.hydrate`；延迟 client.js，先输入/取消勾选/聚焦，再断言同一元素身份、live 状态、零 create、事件/data 与 `?mismatch=1` 的 fault + 完整 install 回退。
- `npm run verify:remote-sse`：`apps/remote-sse` 不是 WebSocket；用 EventSource 收 SSE、fetch POST 发消息，验证 install / data / event / geometry / viewport（含 resize）/ 断线重连与 resync。`npm run remote:sse` 可手动查看。
- `npm run verify:static-tree`：运行 `apps/static-tree/build.mjs` 生成树文件；验证产物通过 `validateTreeDocument`、重复构建逐字节一致、浏览器里 Engine.install 可加载、故意非法的树让构建非零退出并报出 `order 必须是非负整数`。
- Playwright 浏览器默认按 `node_modules/playwright-core` 的版本寻找；缺浏览器时运行 `node node_modules/playwright-core/cli.js install firefox webkit`。`playwright-core` 不低于 1.66：1.65 配套的 Firefox 159 在 `verify-foundation` 的 axe 审计中会 Page crashed（本地和 CI 都可复现）；1.66 的 Firefox 1586 正常。
- `npm run check:perf`：固定 3 会话协议负载（install / data / patch），比较 renderer counts、消息数、JSON 字节与 faults/resyncs 与 `bench/perf-baseline.json`；不使用墙钟阈值，已包含在 `npm run check`。
- `npm run bench:server`：Node 协议级 SSE+POST 并发基准（默认 4 会话 × 20 事件）；`--save`/`--check` 管理 `bench/server-baseline.json`，同机容差比较。详见 [performance.md](performance.md)。
- `npm run check:api`：用 API Extractor 比对 `api/*.api.md` 报告；有意改 API 后运行 `npm run update:api` 并审阅差异。`npm run check:publint`：用 publint 检查七个包的发布导出。`npm run check:knip`：用 knip 查未使用文件和导出（`.knip.json`；脚手架模板由 `verify:scaffold` 覆盖，不在此扫描内）。`npm run check:workflows`：用 `@action-validator/cli` 校验 workflow YAML。
- 找不到浏览器时以退出码 2 提示设置 `NL_BROWSER`。

## 性能基准

见 [performance.md](performance.md)：`npm run check:perf` 是机器无关的确定性守卫，`npm run bench:server` 是真实 SSE+POST 服务的 Node 协议级并发基准；各自基线分别在 `bench/perf-baseline.json` 与 `bench/server-baseline.json`。

## 覆盖率口径

- provider 是 `@vitest/coverage-v8`，只统计 `packages/*/src`；纯类型 / 转发文件（`types.ts`、`protocol.ts`、`host.ts`、protocol 的 index）排除。
- 阈值在 `vitest.config.ts`，按 Vitest 4 的 AST 重映射基线设置；只能上调，不能为了让 CI 过而下调。
- `host-dom.ts` 的单测覆盖很低是预期的：它是 DOM 薄封装，真正的行为由 `tools/verify.mjs` 在真浏览器里验证。不要为了数字给它写假 DOM 单测。
- 新增纯类型文件时同步加 exclude；它出现运行时代码后删掉对应 exclude。

## 样本

- 正例在 `schema/tree/example/`：必须通过 schema，带 `root` 的文档要能装进引擎。
- 反例在 `schema/tree/invalid/`，由 `manifest.json` 驱动：`scope: schema` 断言 schema 拒绝，`scope: engine` 断言装机时产生指定 `fault` 与消息片段。
- 反例必须同时在 manifest 登记，否则 `packages/engine/test/samples.test.ts` 会失败。
- 重复 `order` 不是错误：排序按 layout 位置兜底，不要为它造反例。

## e2e 与失败产物

- 浏览器脚本统一走 `tools/e2e.mjs`：server 用 `PORT=0` 由系统分配端口，读 `READY` 行拿真实地址。
- 条件等待用 `waitUntil` / `page.waitForFunction`，不靠固定 sleep 断言。
- 失败时截图写到 `test-results/<script>/failure.png`；CI 会把 `test-results/` 与 `apps/*/shot*.png` 作为 artifact 上传。
- 本地失败先看截图，再看脚本打印的 `WAIT TIMEOUT` 与状态栏文本。

## CI

- `unit`：Ubuntu Node 22 / 24 与 Windows Node 22；不 build，跑生成物检查、测试类型检查与单测。
- `check`：Ubuntu Node 22；跑 `check:ci`、Python 单测、`npm audit --audit-level=critical`，上传覆盖率。
- `e2e`：Windows（Edge）与 Ubuntu（Chrome）；安装 uv 与 Playwright 的 Firefox / WebKit，build 后跑 `verify:all`（含 axe、设备模拟与跨浏览器关键路径），失败上传截图。
- 触发：push 到 main、pull_request、手动；PR 上会取消同一分支的旧任务。

## GitHub 原生自动化

- Dependabot：`.github/dependabot.yml` 每周更新 npm 与 github-actions；仓库已启用 Dependabot alerts 与 security updates。
- `.github/workflows/dependency-review.yml`：PR 依赖变更审查；`high` 阻断，失败时在 PR 留摘要。
- `.github/workflows/pr-title.yml`：PR 标题必须是 Conventional Commits（Dependabot PR 跳过）；不再等发布时才检查。
- `.github/workflows/dependabot-auto-merge.yml`：Dependabot 的 patch / minor PR 在所有必需检查通过后自动 squash 合入；major 不自动合并。
- `.github/workflows/scorecard.yml`：每周 OpenSSF Scorecard 扫描并上传 SARIF 到 code scanning。
- Actions 固定到 commit SHA，由 Dependabot 的 github-actions 更新跟随升级；`npm run check:workflows` 校验 workflow YAML。
- 仓库设置：allow auto-merge / update branch / delete branch on merge 已开；Dependabot alerts 与 security updates 已开。`main` 的必需检查是 check、unit（Linux Node 22/24 + Windows Node 22）、e2e（Linux/Windows）、Dependency review、Validate PR title，并启用 required conversation resolution；CodeQL 仍在普通 PR 与 main push 运行。2026-12-16 实测发现 Dependabot PR 不运行 code scanning（CodeQL=NEUTRAL、Analyze×3 缺失），把 CodeQL 设为必需会永久阻塞 auto-merge，因此已将 CodeQL 四项从必需 contexts 移除。
- PR #48 / #49 已验证普通 PR 检查；Dependabot auto-merge 在普通 PR 上正确 skipped。2026-12-16 用 Dependabot 页面 “Check for updates”（需要进入 Recent update jobs 详情页）手动触发；通过 `@dependabot ignore this major version` 让 `@types/node` 从 26、25 依次退到 patch PR #56（24.19.4→24.19.5）。[workflow run 49820847105](https://github.com/HanYang06/NLFramework/actions/runs/49820847105) 成功并启用 autoMergeRequest（app/github-actions，SQUASH）；在移除 Dependabot PR 不运行的 CodeQL 必需检查后，必需检查全过，GitHub 于 14:36:31Z 由 app/github-actions 自动 squash 合并为 `ca3d556`。未满足条件的 major PR #51–#55 没有被自动合并，Dependabot 已按 ignore 命令关闭。
- Scorecard 首跑（2026-12-15，run 49535376457，v5.7.0）为 **5.6/10**；2026-12-16 PR #50 合入 main 后 run 49818611345 为 **6.0/10** 并上传 SARIF。当前低分项：Code-Review 0、Maintained 0（仓库创建不足 90 天）、Token-Permissions 0（release/auto-merge 所需写权限）、Pinned-Dependencies 8、Vulnerabilities 9（1 个 moderate dev 传递依赖 `semver`，经 `@microsoft/api-extractor`）、CII-Best-Practices / Fuzzing / Contributors 0；SAST 10、CI-Tests 10、Security-Policy / Dangerous-Workflow / Dependency-Update-Tool / Binary-Artifacts / License 10；Branch-Protection / Packaging / Signed-Releases 为 -1。结论：非阻断基线，不把分数设成门禁；写权限与治理项留待后续判断。

## 安全扫描

- 仓库启用 GitHub 原生 **CodeQL code scanning**（default setup，`security-extended` 查询套件）：覆盖 `actions` / `javascript-typescript` / `python`，在 push 到 `main`、pull request 和每周计划时运行；首轮结果见 [run 49529594729](https://github.com/HanYang06/NLFramework/actions/runs/49529594729)。
- 告警在 [Security → Code scanning](https://github.com/HanYang06/NLFramework/security/code-scanning) 查看。2026-12-15 人工研判当时 4 个 open CodeQL alert：
  - `#1` high `js/polynomial-redos`（`create-nlframework` 的 `suggestProjectName`）：成立。未锚定的 trim 正则对大量 `-` 会二次回溯；本分支改成线性下标 trim，补了 30000 个连字符的回归用例。
  - `#2`–`#4` medium `js/prototype-pollution-*`（`packages/engine/src/store.ts` 的 `setPath`）：路径段在写入前已有 `UNSAFE_SEGMENTS` 守卫，直接赋值是 CodeQL 没识别 `Set.has` 导致的告警；本分支改用 `Object.defineProperty` 加统一自有子节点 helper 加固，`safety.test.ts` 的污染攻击用例继续通过。
  - 结论：4 个旧 alert 均已研判并在 `phase-1-internal` 修复；PR #50 合入 main 后 2026-12-16 的 CodeQL 重扫已使 4 个旧 alert 全部关闭。PR #50 又出现过 #16 `js/prototype-pollution-utility`（指向 `defineOwn` helper），在 helper 内加入显式原型键守卫后重扫也关闭；当前 open CodeQL 0。
- CodeQL 不是 `npm run check` 的一部分，也不替代单测、真浏览器验收和人工审计：它只找静态可识别的漏洞模式，查不出业务授权和所有运行时输入边界。依赖风险仍由 Dependabot 与 `npm audit --audit-level=critical` 覆盖。
- 安全报告走 [SECURITY.md](../../SECURITY.md) 的私密入口；公开 issue / PR 不放利用细节。

## 加一个测试

1. 引擎语义放 `packages/engine/test/`，用 `FakeHost`；不要引入 jsdom。
2. SDK / 高层层放 `packages/sdk-ts/test/`，优先复用现有 `setup()`。
3. 门禁脚本的负例放 `tools/test/`，用临时目录造 fixture。
4. 断言失败要能看出哪个节点、哪个字段、期望什么；不要写只断言 `true` 的用例。
5. 新能力先更新 [status.md](../status.md) 的证据；验收通过后，把 [backlog.md](../backlog.md) 里对应的行移到 [history/backlog-archive.md](../history/backlog-archive.md)。

## 已知缺口

- `host-dom.ts` 没有单测，只有 e2e；物理真机（iOS Safari / Android Chrome）走查仍未执行（本轮没有设备）。`verify:mobile` 只是设备描述符模拟；结论与待复核项见 [responsive.md](../reference/responsive.md) 的「真机走查结论」。
- 基础组件的视觉回归是计算样式断言，不是像素级截图比对：它锁布局、边框、圆角、定位、关键颜色和动画名，但不捕捉字体渲染差异。

## 相关

- [writing.md](writing.md)：文档检查与写法。
- [release.md](release.md)：发布前要跑的检查。
- [status.md](../status.md)：每项能力的证据与缺口。
