# 测试与验收

这篇讲「哪里测什么、命令怎么跑、失败看哪里」。能力状态与证据仍在 [status.md](../status.md)，待办在 [backlog.md](../backlog.md)。

## 分层

| 层       | 跑在哪        | 管什么                                             | 入口                                   |
| -------- | ------------- | -------------------------------------------------- | -------------------------------------- |
| 单测     | Node + 假宿主 | 引擎语义、SDK、主题控制器、门禁脚本                | `npm test`                             |
| 工具自测 | Node          | `check-docs` / `check-themes` / 静态路径的负例     | 随 `npm test` 一起跑                   |
| 跨语言   | Node + Python | Python 造树、消息形状、窗口切片与 order 规则       | `npm run test:py`、`npm run verify:py` |
| e2e      | 真浏览器      | 真实 DOM、焦点、键盘、输入法、滚动、主题、断线重连 | `npm run verify:all`                   |

单测不依赖 `dist/`：`vitest.config.ts` 把 `@hanyang06/*` 指到源码，`tsconfig.test.base.json` 也让测试类型检查走源码。e2e 与 `apps/*` 仍直接 import 构建产物，所以先 `npm run build`。

## 命令

- `npm run clean`：删 dist、tsbuildinfo、`coverage/`、`test-results/`
- `npm run build`：`gen` + `tsc -b`，包顺序由项目引用决定
- `npm run check`：build / typecheck / lint / format / themes / docs / api / packages / 覆盖率
- `npm run check:ci`：clean 后从生成物检查开始跑 `check`
- `npm test`：单测；`npm run test:coverage` 带 v8 覆盖率与阈值
- `npm run test:py`：Python SDK 的 `unittest`（零额外依赖）
- `npm run verify:all`：全部端到端脚本顺序跑；`NL_SKIP_PY=1` 跳过 Python
- `npm run verify:foundation`：基础契约 fixture（载荷、表单焦点、a11y 名称、slot/grid/定位）并用 dev-only 的 `tools/vendor/axe.min.js` 跑 0 critical
- 找不到浏览器时以退出码 2 提示设置 `NL_BROWSER`

## 覆盖率口径

- provider 是 `@vitest/coverage-v8`，只统计 `packages/*/src`，排除纯类型/转发文件（`types.ts`、`protocol.ts`、`host.ts`、protocol 的 index）。
- 阈值在 `vitest.config.ts`：当前按 Vitest 4 的 AST 重映射基线设置，只能上调，不能为了让 CI 过而下调。
- `host-dom.ts` 的单测覆盖很低是预期的：它是 DOM 薄封装，真正的行为由 `tools/verify.mjs` 在真浏览器里证明。不要为了数字给它写假 DOM 单测。
- 新增纯类型文件时同步加 exclude；一旦它出现运行时代码，就删掉对应 exclude。

## 样本

- 正例在 `schema/tree/example/`：必须通过 schema，且带 `root` 的文档要能装进引擎。
- 反例在 `schema/tree/invalid/`：由 `manifest.json` 驱动。`scope: schema` 断言 schema 拒绝；`scope: engine` 断言装机时产生指定 `fault` 与消息片段。
- 新增反例必须同时在 manifest 登记；没登记的样本会被 `packages/engine/test/samples.test.ts` 判失败。
- 重复 `order` 不是错误：排序按 layout 位置兜底。不要为它造反例。

## e2e 与失败产物

- 所有浏览器脚本走 `tools/e2e.mjs`：server 用 `PORT=0` 由系统分配，读 `READY` 行拿真实地址；不再写死端口。
- 条件等待用 `waitUntil` / `page.waitForFunction`，不靠固定 sleep 断言。
- 失败时截图写到 `test-results/<script>/failure.png`；CI 会把 `test-results/` 与 `apps/*/shot*.png` 作为 artifact 上传。
- 本地失败先看截图，再看脚本打印的 `WAIT TIMEOUT` 与状态栏文本。

## CI

- `unit`：Ubuntu Node 22 / 24 + Windows Node 22，不 build，跑生成物检查、测试类型检查与单测。
- `check`：Ubuntu Node 22，跑 `check:ci`、Python 单测、`npm audit --audit-level=critical`，上传覆盖率。
- `e2e`：Windows（Edge）与 Ubuntu（Chrome），build 后跑 `verify:all`，失败上传截图。
- 触发：`push` 到 main、`pull_request`、手动；PR 上会取消同一分支的旧任务。

## 加一个测试

1. 引擎语义放 `packages/engine/test/`，用 `FakeHost`；不要引入 jsdom。
2. SDK / 高层层放 `packages/sdk-ts/test/`，优先复用现有 `setup()`。
3. 门禁脚本的负例放 `tools/test/`，用临时目录造 fixture。
4. 断言失败要能看出「哪个节点、哪个字段、期望什么」；不要写只断言 `true` 的用例。
5. 新能力先更新 [status.md](../status.md) 的证据；验收通过后，把 [backlog.md](../backlog.md) 里对应的行移到 [history/backlog-archive.md](../history/backlog-archive.md)。

## 已知缺口

- `host-dom.ts` 没有单测，只有 e2e；axe 检查只在 `verify:foundation` 里跑，真机走查还没有自动化。
- API 快照只锁导出名，不锁签名；类型级契约仍靠 `tsc`。
- 没有视觉回归与跨浏览器（Firefox/WebKit）矩阵。
