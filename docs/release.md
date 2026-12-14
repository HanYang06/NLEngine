# 发布与 npm 包

**当前状态**：`0.1.0-alpha` 的发布物已就绪（五个运行时包 + `create-nlframework` 脚手架），实际发布等待 npm 账号与 scope 归属确认；进度只看 [status.md](status.md)，待办见 [backlog.md](backlog.md) 的 P6-05。本文记录发布口径与操作，不维护进度。

## 许可

MIT，见 [../LICENSE](../LICENSE)。五个运行时包与脚手架各自的目录里也带一份 `LICENSE`；修改、分发、二次开发时保留版权与许可声明即可。

## 包与版本

| npm 包                          | 目录                          | 作用                             |
| ------------------------------- | ----------------------------- | -------------------------------- |
| `@nlframework/protocol`         | `packages/protocol`           | 树与消息协议类型                 |
| `@nlframework/engine`           | `packages/engine`             | 树到 DOM 的运行时核心            |
| `@nlframework/components-basic` | `packages/components-basic`   | card / item / panel / split      |
| `@nlframework/theme`            | `packages/theme`              | 主题控制器、token 与两套主题样式 |
| `@nlframework/sdk`              | `packages/sdk-ts`             | TypeScript SDK                   |
| `create-nlframework`            | `packages/create-nlframework` | `npm create nlframework` 脚手架  |

- 全部包版本 lockstep：`0.1.0-alpha`；内部依赖写精确的同版本号，改版本时一起改，`npm run check:packages` 会核对。
- scope 是 `@nlframework`。原来的 `@nl` 已被 npm 上其他用户占用，不能再用。发布前 npm 账号需要拥有 `nlframework` scope（`nlframework` 用户名或同名组织）。
- `0.1.0-alpha` 是预发布版本：`npm publish` 必须带 `--tag alpha`，否则 npm 拒绝（已验证）。不要把预发布顶成 `latest`。
- 脚手架模板里的 `@nlframework/*` 依赖也固定为 `0.1.0-alpha`；发新版本时模板要一起改（`npm run verify:scaffold` 会核对）。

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
npm publish --workspace @nlframework/protocol --tag alpha
npm publish --workspace @nlframework/engine --tag alpha
npm publish --workspace @nlframework/components-basic --tag alpha
npm publish --workspace @nlframework/theme --tag alpha
npm publish --workspace @nlframework/sdk --tag alpha
npm publish --workspace create-nlframework --tag alpha
```

顺序从被依赖到依赖方（protocol → engine → components-basic → theme → sdk → create）：先发依赖，后面包的依赖才解析得到。

没有登录时可以用 `--dry-run` 检查 tarball 与 tag，例如：

```bash
npm publish --workspace @nlframework/protocol --tag alpha --dry-run
```

## 发布后验证

- `npm view @nlframework/engine@0.1.0-alpha` 等能查到包与版本；dist-tag `alpha` 指向它。
- 在仓库外新建目录执行 `npm create nlframework@latest my-app -- --template ts`，再 `npm install`、`npm run build`、`npm run dev`；这一步开始就是独立外部 dogfood。
