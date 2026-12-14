# 发布与 npm 包

**当前状态**：2026-12-15 已用 npm 用户名 `hanyang06` 发布 `0.1.0-alpha`（五个运行时包在 `@hanyang06` scope，脚手架包是 `create-nlframework`）。`0.1.0-alpha.2` 已由 GitHub Actions 的 Release workflow 用 Trusted Publishing 自动发布（run 49349382317）；两个 tag 的 GitHub Release 也已补建（发布说明在 `docs/releases/`）。进度只看 [status.md](status.md)，待办见 [backlog.md](backlog.md)。首次发布后的外部 dogfood 见 [dogfood-0.1.0-alpha.md](dogfood-0.1.0-alpha.md)。

## 许可

MIT，见 [../LICENSE](../LICENSE)。五个运行时包与脚手架各自的目录里也带一份 `LICENSE`；修改、分发、二次开发时保留版权与许可声明即可。

## 包与版本

| npm 包                        | 目录                          | 作用                             |
| ----------------------------- | ----------------------------- | -------------------------------- |
| `@hanyang06/protocol`         | `packages/protocol`           | 树与消息协议类型                 |
| `@hanyang06/engine`           | `packages/engine`             | 树到 DOM 的运行时核心            |
| `@hanyang06/components-basic` | `packages/components-basic`   | card / item / panel / split      |
| `@hanyang06/theme`            | `packages/theme`              | 主题控制器、token 与两套主题样式 |
| `@hanyang06/sdk`              | `packages/sdk-ts`             | TypeScript SDK                   |
| `create-nlframework`          | `packages/create-nlframework` | `npm create nlframework` 脚手架  |

- 全部包版本 lockstep；内部依赖写精确的同版本号，改版本时一起改。`npm run check:packages` 校验内部版本。
- scope 是 `@hanyang06`（用户的 npm 用户名个人 scope，不需要组织）。原来的 `@nl` 已被 npm 上其他用户占用，不能再用。
- dist-tag：0.1.0 稳定版之前，`latest` 指向最新的 alpha（`npm i @hanyang06/engine` 与 `npm create nlframework@latest` 都会拿到最新 alpha）。发布要显式给 `--tag latest`——npm 对 prerelease 必须显式指定 tag，否则拒绝。`alpha` 这个 tag 只在首版由 npm 自动带上，不作为安装入口。
- 脚手架两个模板（js / ts）里的 `@hanyang06/*` 依赖、`create-nlframework` 的 `VERSION` 也跟包版本 lockstep。`npm run check:release -- v<version>` 会核对 tag、六个包、模板依赖和 VERSION。

## 发布前检查

```bash
npm run check                                  # 构建、类型、lint、格式、主题、文档、API、包清单、覆盖率
npm run check:release -- v0.1.0-alpha.2        # tag 与版本、模板依赖、脚手架 VERSION 一致
npm run verify:pack                            # 五个运行时包的 tarball：干净安装 + import + 类型 + CSS 导出
npm run verify:scaffold                        # 脚手架：js / ts 双模板生成 + 安装 + build + 真浏览器
```

## 自动发布（GitHub Actions + Trusted Publishing）

[.github/workflows/release.yml](../.github/workflows/release.yml) 在推送 `v*.*.*` tag 时触发；也可以手动 workflow_dispatch 并输入已存在的 tag（代码取所选分支，通常 main；版本仍以 tag 为准）。它做这些事：

1. `tools/check-release.mjs` 核对 tag 与版本；
2. `npm ci` 后跑 `npm run check`、`npm run verify:pack`、`npm run verify:scaffold`；
3. `tools/publish-release.mjs` 按依赖顺序 `npm publish`：protocol → engine → components-basic → theme → sdk → create-nlframework；已存在的版本跳过，所以失败重跑可以从断点继续；
4. 等 registry 可见后核对每个包的 `latest` 都指向这次版本；
5. `tools/publish-github-packages.mjs` 把五个 scoped 运行时包同步到 GitHub Packages 的 npm registry（`npm.pkg.github.com`，`GITHUB_TOKEN` + job 的 `packages: write`；已存在跳过）。`create-nlframework` 是 unscoped，不在 GitHub Packages（该 registry 只接受 owner scope 的 scoped 包）；
6. `tools/create-github-release.mjs` 用 `gh release create` 为这个 tag 建 GitHub Release（读 `docs/releases/<tag>.md` 作为说明，prerelease 自动标记；已存在则跳过）。workflow 的 job 权限里有 `contents: write` 供这一步使用。

发布身份用 **npm Trusted Publishing**（GitHub OIDC）：workflow 的 job 有 `id-token: write`，不需要 `NPM_TOKEN`，也不需要本机登录/2FA。npm 侧每个包需要配一次 Trusted Publisher，指向仓库 `HanYang06/NLFramework` 和文件名 `release.yml`、允许 publish：

```bash
npm trust github @hanyang06/protocol --file release.yml --repo HanYang06/NLFramework --allow-publish -y
npm trust github @hanyang06/engine --file release.yml --repo HanYang06/NLFramework --allow-publish -y
npm trust github @hanyang06/components-basic --file release.yml --repo HanYang06/NLFramework --allow-publish -y
npm trust github @hanyang06/theme --file release.yml --repo HanYang06/NLFramework --allow-publish -y
npm trust github @hanyang06/sdk --file release.yml --repo HanYang06/NLFramework --allow-publish -y
npm trust github create-nlframework --file release.yml --repo HanYang06/NLFramework --allow-publish -y
```

（配置 Trusted Publisher 本身要账号登录并过一次 2FA；配好之后每次发布就不用了。也可在 npmjs.com 对应包的 Settings → Trusted Publisher 里点。）

### 发一个版本的步骤

1. 六个包版本、内部依赖、两个模板依赖、`create-nlframework` 的 `VERSION` 一起改到新版本并提交（先合入 main）。
2. 在 main 上打 tag 并推：

```bash
git tag v0.1.0-alpha.2
git push origin v0.1.0-alpha.2
```

3. 看 Actions 的 Release run；成功后 workflow summary 列出本次发布的包。发布后可用 `npm view @hanyang06/engine@0.1.0-alpha.2 version` 等再确认。

### GitHub Packages（第二个 npm registry）

GitHub 仓库侧边的 Packages 区用的是 `https://npm.pkg.github.com`，和 npmjs 不是同一个 registry，不会自动同步。Release workflow 在 npmjs 发布成功后，额外把五个 `@hanyang06/*` 运行时包同步过去（用 `GITHUB_TOKEN`，job 里给了 `packages: write`）；`create-nlframework` 因为不是 scoped 包，只在 npmjs。

用 GitHub Packages 安装（即使包是 public 也要 GitHub token）：

```bash
# .npmrc
@hanyang06:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
npm i @hanyang06/engine
```

回填或重跑：Actions 里对 Release workflow 点 Run workflow，输入已有 tag（例如 `v0.1.0-alpha.2`）；或者本地 `NODE_AUTH_TOKEN=<有 packages: write 的 token> node tools/publish-github-packages.mjs v<version>`。2026-12-15 用 workflow_dispatch 回填了 `0.1.0-alpha.2`（run 49354232003），日志显示 5 个包发布完成。

## 手动发布（只在首次 bootstrap 或自动流程不可用时）

`npm login` 后可以用和 CI 相同的脚本：`npm run publish:release -- v<version>`（本地 `npm publish` 仍要过账号 2FA；已存在的版本会跳过）。单包 dry-run 检查 tarball：

```bash
npm publish --workspace @hanyang06/protocol --tag latest --dry-run
```

## 发布后验证

- `npm view @hanyang06/engine@<version> version` 能查到；`npm view @hanyang06/engine dist-tags --json` 的 `latest` 指向它。
- 在仓库外新建目录执行 `npm create nlframework@latest my-app -- --template ts`，再 `npm install`、`npm run build`、`npm run dev`；这一步开始就是独立外部 dogfood。
