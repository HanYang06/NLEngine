# 发布与 npm 包

**当前状态**：2026-12-15 已用 npm 用户名 `hanyang06` 发布 `0.1.0-alpha`：五个运行时包放在 `@hanyang06` scope，脚手架包是 `create-nlframework`。发布后的外部 dogfood 记录见 [dogfood-0.1.0-alpha.md](dogfood-0.1.0-alpha.md)；进度只看 [status.md](status.md)，待办见 [backlog.md](backlog.md)。本文记录发布口径与操作，不维护进度。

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

- 全部包版本 lockstep：`0.1.0-alpha`；内部依赖写精确的同版本号，改版本时一起改，`npm run check:packages` 会核对。
- scope 是 `@hanyang06`（用户的 npm 用户名个人 scope，不需要组织）。原来的 `@nl` 已被 npm 上其他用户占用，不能再用。
- `0.1.0-alpha` 是预发布版本：`npm publish` 必须带 `--tag alpha`，否则 npm 拒绝（已验证）。实测 npm 首次发布会同时把 `latest` 也指向 `0.1.0-alpha`；现在每个包的 `latest` 与 `alpha` 都指向它。以后发稳定版时再把 `latest` 移到稳定版。
- 脚手架模板里的 `@hanyang06/*` 依赖也固定为 `0.1.0-alpha`；发新版本时模板要一起改（`npm run verify:scaffold` 会核对）。

## 发布前检查

```bash
npm run check           # 构建、类型、lint、格式、主题、文档、API、包清单、覆盖率
npm run verify:pack     # 五个运行时包的 tarball：干净安装 + import + 类型 + CSS 导出
npm run verify:scaffold # 脚手架：js / ts 双模板生成 + 安装 + build + 真浏览器
```

## 发布步骤（账号就绪后）

```bash
npm login
npm whoami
npm publish --workspace @hanyang06/protocol --tag alpha
npm publish --workspace @hanyang06/engine --tag alpha
npm publish --workspace @hanyang06/components-basic --tag alpha
npm publish --workspace @hanyang06/theme --tag alpha
npm publish --workspace @hanyang06/sdk --tag alpha
npm publish --workspace create-nlframework --tag alpha
```

顺序从被依赖到依赖方（protocol → engine → components-basic → theme → sdk → create）：先发依赖，后面包的依赖才解析得到。

没有登录时可以用 `--dry-run` 检查 tarball 与 tag，例如：

```bash
npm publish --workspace @hanyang06/protocol --tag alpha --dry-run
```

## 发布后验证

- `npm view @hanyang06/engine@0.1.0-alpha` 等能查到包与版本；dist-tag `alpha` 指向它。
- 在仓库外新建目录执行 `npm create nlframework@latest my-app -- --template ts`，再 `npm install`、`npm run build`、`npm run dev`；这一步开始就是独立外部 dogfood。
