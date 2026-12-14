# 参与贡献

感谢你愿意帮 NLFramework 变得更好。开始之前建议先读 [AGENTS.md](AGENTS.md) 与 [docs/README.md](docs/README.md)：仓库边界、测试要求、状态与待办的更新规则都在那里。

## 开发环境

- Node >= 22、npm >= 10
- 真浏览器验收需要本机 Edge / Chrome，或用 `NL_BROWSER` 指向浏览器可执行文件

```bash
npm ci
npm run build
npm test            # 单测（假宿主，不需要浏览器 / dist）
npm run check       # 完整静态检查与覆盖率门槛
npm run verify:all  # 真浏览器端到端（先 build）
```

Python SDK 的测试是 `npm run test:py`（需要 Python >= 3.10）。

## 改动的规则

- 一次改动只做一件事；当前队列与验收标准看 [docs/backlog.md](docs/backlog.md)。
- 改了行为，就要在同一次改动里更新 [docs/status.md](docs/status.md) 的证据与缺口，以及对应的 backlog 行。
- 不要在改动里降低测试门槛、跳过失败测试或删掉证据。
- 引擎、渲染器、kind 只能通过 `Host` 碰浏览器；SDK 不碰 DOM。详见 [AGENTS.md](AGENTS.md)。
- 组件 settings 契约只在 `schema/tree/kinds.json` 定义，改完运行 `npm run gen`，不要手改生成物。

## 提交与 PR

- 提交信息用中文 conventional commit，并在末尾带 backlog 编号，例如 `fix(engine): 修复异步通道版本推进（P1-05）`。
- PR 标题同样用 Conventional Commits（如 `feat(scaffold): 交互式提问`）；发布说明按 PR 标题归组并链接到本 PR。用户可见变化写在 PR 的「发布说明」段，发版前按 [docs/process/release.md](docs/process/release.md) 生成并校验发布说明。
- 每个 PR 写清：改了什么、为什么、跑了哪些命令、还有什么没验证。
- 改了浏览器可见行为时，请跑对应的 `npm run verify:*`（或 `npm run verify:all`）。

## 文档

- 仓库文档（`docs/`、根 README、发布说明）用简体中文；给 agent 的说明（`AGENTS.md`、`.agents/skills/`）用英文。
- 新增 `docs/` 下的文档要在 [docs/README.md](docs/README.md) 登记，写法按 [docs/process/writing.md](docs/process/writing.md)。状态只写在 [docs/status.md](docs/status.md)，待办只写在 [docs/backlog.md](docs/backlog.md)；完成项归档到 [docs/history/backlog-archive.md](docs/history/backlog-archive.md)。

## 安全问题

不要用公开 issue 报告漏洞，请看 [SECURITY.md](SECURITY.md)。
