# 协作约定

## 命令

- 安装与构建：`npm ci`、`npm run build`
- 单测：`npm test`（不需要先 build）；覆盖率：`npm run test:coverage`
- 静态检查一条龙：`npm run check`；干净树复现 CI：`npm run check:ci`
- 端到端：`npm run verify:all`（需要本机浏览器；`NL_SKIP_PY=1` 跳过 Python）
- 文档/契约/包清单：`npm run check:docs`、`check:api`、`check:packages`

## 约定

- 一次只关一条 `docs/backlog.md` 条目；做完同步 `docs/status.md` 的证据与缺口。
- 提交用中文 conventional commit，并带 backlog 编号（如 `fix(engine): ...（P4-03）`）。
- 运行时保持零依赖；不轻易加工具，借来的东西必须能拔掉。
- 改引擎语义先写测试；不要用固定 sleep 做 e2e 断言。
- 生成物由 `npm run gen` 产出，提交前跑 `npm run check:generated`。
