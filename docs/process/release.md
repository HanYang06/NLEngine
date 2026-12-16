# 发布与 npm 包

发版的步骤、包顺序与注意事项。已发布版本与当前状态只看 [status.md](../status.md)，各版本说明见 [history/releases/](../history/releases/v0.1.0-alpha.3.md)，待办在 [backlog.md](../backlog.md)。

## 包与版本

| npm 包                        | 目录                          | 作用                                                                             |
| ----------------------------- | ----------------------------- | -------------------------------------------------------------------------------- |
| `@hanyang06/protocol`         | `packages/protocol`           | 树与消息协议类型                                                                 |
| `@hanyang06/engine`           | `packages/engine`             | 树到 DOM 的运行时核心                                                            |
| `@hanyang06/components-basic` | `packages/components-basic`   | card / item / panel / split / table / date / popover / drawer / toast / skeleton |
| `@hanyang06/theme`            | `packages/theme`              | 主题控制器、token 与两套主题样式                                                 |
| `@hanyang06/sdk`              | `packages/sdk-ts`             | TypeScript SDK                                                                   |
| `@hanyang06/nlframework`      | `packages/nlframework`        | 一次安装的聚合入口：重导出 + 子路径 + 合并样式                                   |
| `create-nlframework`          | `packages/create-nlframework` | `npm create nlframework` 脚手架                                                  |

- 全部包版本 lockstep；内部依赖写精确的同版本号，改版本时一起改。`npm run check:packages` 校验内部版本。
- 面向使用者的默认入口是 `@hanyang06/nlframework`：它把五个运行时包声明为依赖，根入口与五个原包子路径分别重导出它们的 API，并带合并样式入口；另有可选的 `/ssr` 子路径做服务端预渲染、`/build` 子路径做构建期静态 tree。原来的五个包仍可以单独安装，依赖方向不变。
- scope 是 `@hanyang06`。`@nl` 已被 npm 上其他用户占用，不能再用。
- 0.1.0 稳定版之前 `latest` 指向最新 alpha；npm 发布 prerelease 必须显式带 `--tag latest`。`alpha` 这个 tag 只在首版由 npm 自动带上，不作为安装入口。
- 脚手架两个模板（js / ts）只声明聚合入口 `@hanyang06/nlframework`，版本跟其余包 lockstep；`create-nlframework` 的 `VERSION` 也一致。`npm run check:release -- v<version>` 核对 tag、七个包、模板依赖和 VERSION。
- 许可：MIT，见 [../LICENSE](../../LICENSE)。六个运行时包与脚手架目录里也各带一份 `LICENSE`。

## 发布前检查

```bash
npm run check                             # 构建、类型、lint、格式、主题、文档、API、包清单、覆盖率
npm run check:release -- v<version>       # tag 与版本、模板依赖、脚手架 VERSION 一致
npm run verify:pack                       # 六个运行时包的 tarball：聚合入口单依赖安装 + import + 类型 + CSS 导出
npm run verify:scaffold                   # 脚手架：js / ts 双模板生成 + 安装 + build + 真浏览器
```

## 发布说明

发布说明存放在 `docs/history/releases/<tag>.md`，会原样作为 GitHub Release 正文。它由 PR 自动生成，不再手写一份摘要。

- **PR 是条目单位**：生成器取上一个 tag 到当前 tag 之间合并的 PR，按 Conventional Commits 类型分组（`feat` 新功能、`fix` 修复、`perf` 性能、`docs` 文档、其余工程与维护），每条带 PR 链接和作者。
- **PR 标题必须是 Conventional Commits**，例如 `feat(scaffold): 交互式提问`、`fix(engine): 修复焦点`；PR 上由 `.github/workflows/pr-title.yml` 自动校验；`!` 或正文里的 `BREAKING CHANGE:` 会进入“升级须知”。
- **没有关联 PR 的提交不能发布**：`check-release-notes` 会失败，请先通过 PR 合入。只有两种情况例外：回填历史版本时显式使用 `--allow-unlinked`；或在 PR 关联校验启用前已经进入 main、并被列在 `tools/release-notes.mjs` 的 `LEGACY_UNLINKED_BY_TAG` 指定版本里的完整 SHA。后一种只按版本和 SHA 放行，未关联提交仍会以 commit 链接列出，新提交不得加入该清单。
- **可以人工补，不能删**：可以在自动生成的文件里补 `## 亮点`、升级说明、已知问题或验证细节，但不能删掉自动列出的 PR / 提交条目和标准章节；改完仍要跑校验。

```bash
npm run release:notes -- v<version> --write   # 生成 docs/history/releases/v<version>.md 草稿
npm run check:release-notes -- v<version>    # 校验覆盖范围、必需章节与 compare 链接
```

生成器需要 GitHub token：已 `gh auth login` 可直接用，或在环境里设 `GH_TOKEN`。回填历史版本时追加 `--allow-unlinked`。

## 自动发布（GitHub Actions + Trusted Publishing）

[.github/workflows/release.yml](../../.github/workflows/release.yml) 在推送 `v*.*.*` tag 时触发，也可以手动 `workflow_dispatch` 一个已存在的 tag（代码取所选分支，通常 main；版本仍以 tag 为准）。流程：

1. `tools/check-release.mjs` 核对 tag 与版本。
2. `npm ci` 后先跑 `tools/check-release-notes.mjs` 校验发布说明：覆盖上一个 tag 以来的每个 PR / 提交，必需章节与 compare 链接齐全。发布说明不合格就不会发布。
3. 跑 `npm run check`、`npm run verify:pack`、`npm run verify:scaffold`。
4. `tools/publish-release.mjs` 按依赖顺序发布：protocol → engine → components-basic → theme → sdk → nlframework → create-nlframework；已存在的版本跳过。
5. 等 registry 可见后，核对每个包的 `latest` 都指向这次版本。
6. `tools/publish-github-packages.mjs` 把六个 scoped 运行时包同步到 GitHub Packages 的 npm registry（`npm.pkg.github.com`，`GITHUB_TOKEN` + job 的 `packages: write`；已存在跳过）。`create-nlframework` 是 unscoped，不在 GitHub Packages（该 registry 只接受 owner scope 的 scoped 包）。
7. `tools/create-github-release.mjs` 用 `gh release create` 建 GitHub Release：读取并校验 `docs/history/releases/<tag>.md`；找不到或不合法就失败，不再回退到没有结构的自动文案。prerelease 自动标记，已存在则跳过。workflow 的 job 权限里有 `contents: write` 供这一步使用。

发布身份用 **npm Trusted Publishing**（GitHub OIDC）：job 有 `id-token: write`，不需要 `NPM_TOKEN`，也不需要本机登录 / 2FA。npm 侧每个包要先配一次 Trusted Publisher，指向仓库 `HanYang06/NLFramework` 和文件名 `release.yml`、允许 publish：

```bash
npm trust github @hanyang06/protocol --file release.yml --repo HanYang06/NLFramework --allow-publish -y
npm trust github @hanyang06/engine --file release.yml --repo HanYang06/NLFramework --allow-publish -y
npm trust github @hanyang06/components-basic --file release.yml --repo HanYang06/NLFramework --allow-publish -y
npm trust github @hanyang06/theme --file release.yml --repo HanYang06/NLFramework --allow-publish -y
npm trust github @hanyang06/sdk --file release.yml --repo HanYang06/NLFramework --allow-publish -y
npm trust github @hanyang06/nlframework --file release.yml --repo HanYang06/NLFramework --allow-publish -y
npm trust github create-nlframework --file release.yml --repo HanYang06/NLFramework --allow-publish -y
```

配置 Trusted Publisher 本身需要账号登录并过一次 2FA；配好之后每次发布不再需要。也可以在 npmjs.com 对应包的 Settings → Trusted Publisher 里配置。

### 发一个版本的步骤

1. 七个包版本、内部依赖、两个模板依赖、`create-nlframework` 的 `VERSION` 一起改到新版本并提交（先合入 main）。
2. 在合入版本号的同一个分支上生成并审阅发布说明：`npm run release:notes -- v<version> --write`。需要时补 `## 亮点`、升级须知、已知问题，再提交；不要在 tag 之后才补文案。
3. 在 main 上打 tag 并推送：`git tag v<version>`、`git push origin v<version>`。
4. 看 Actions 的 Release run；成功后 workflow summary 会列出本次发布的包。用 `npm view @hanyang06/engine@<version> version` 确认。

### GitHub Packages（第二个 npm registry）

GitHub 仓库侧边的 Packages 区用的是 `https://npm.pkg.github.com`，和 npmjs 不是同一个 registry，不会自动同步。Release workflow 在 npmjs 发布成功后，额外把六个 `@hanyang06/*` 运行时包同步过去（用 `GITHUB_TOKEN`，job 里给了 `packages: write`）；`create-nlframework` 因为不是 scoped 包，只在 npmjs。

用 GitHub Packages 安装（即使包是 public 也要 GitHub token）：

```bash
# .npmrc
@hanyang06:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
npm i @hanyang06/nlframework
```

回填或重跑：Actions 里对 Release workflow 点 Run workflow，输入已有 tag（例如 `v0.1.0-alpha.2`）；或者本地 `NODE_AUTH_TOKEN=<有 packages: write 的 token> node tools/publish-github-packages.mjs v<version>`。2026-12-15 用 workflow_dispatch 回填了 `0.1.0-alpha.2`（run 49354232003），日志显示 5 个包发布完成。

## 手动发布（只在首次 bootstrap 或自动流程不可用时）

`npm login` 后用和 CI 相同的脚本：`npm run publish:release -- v<version>`（本地 `npm publish` 仍要过账号 2FA；已存在的版本跳过）。单包 dry-run：

```bash
npm publish --workspace @hanyang06/protocol --tag latest --dry-run
```

## 发布后验证

- `npm view @hanyang06/engine@<version> version` 能查到；`npm view @hanyang06/engine dist-tags --json` 的 `latest` 指向它。
- 在仓库外新建目录执行 `npm create nlframework@latest my-app -- --template ts`，再 `npm install`、`npm run build`、`npm run dev`。

## 相关

- [status.md](../status.md)：发布与脚手架能力的现状和证据。
- [testing.md](testing.md)：测试与验收口径。
- [dogfood-0.1.0-alpha.md](../history/dogfood-0.1.0-alpha.md)：首次发布后的外部试用记录。
