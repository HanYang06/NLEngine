# NLFramework

[![CI](https://github.com/HanYang06/NLFramework/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/HanYang06/NLFramework/actions/workflows/ci.yml)
[![Release](https://github.com/HanYang06/NLFramework/actions/workflows/release.yml/badge.svg)](https://github.com/HanYang06/NLFramework/actions/workflows/release.yml)
[![npm](https://img.shields.io/npm/v/@hanyang06/engine?label=npm)](https://www.npmjs.com/package/@hanyang06/engine)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

NLFramework（简称 NL）是一个 UI 框架，引擎（`packages/engine`）是它的运行时核心。一棵树 + 四种更新方式：输入是可序列化的树，输出是 DOM。

## 安装

日常使用只装聚合入口：

```bash
npm i @hanyang06/nlframework
```

它会一并安装 `@hanyang06/protocol`、`@hanyang06/engine`、`@hanyang06/components-basic`、`@hanyang06/theme` 和 `@hanyang06/sdk`。根入口重导出 engine、基础组件、主题和 `Sdk`，并带 `sdk` / `protocol` 命名空间：

```ts
import "@hanyang06/nlframework/styles.css";
import "@hanyang06/nlframework/themes/light.css";
import { bindEvents, DomHost, Engine, Sdk, basicKinds } from "@hanyang06/nlframework";
```

每个原包仍可单独安装，依赖方向不变。完整子路径（engine / sdk / protocol / theme / components-basic / ssr / build）、样式和打包验收见 [聚合包 README](packages/nlframework/README.md)。

## 现在有什么

**引擎**（`packages/engine`，运行时零依赖）

- 装一棵树：id 镜像到 `data-nl-id`，元素和节点一一对得上
- 四种更新：整棵树 / 局部树 / 单节点 / 数据
- 换页不重建：切走是摘下来收着，切回来是同一批元素
- 列表由数据展开：数组、以 id 为键的 map、窗口化、按字段选模板、嵌套集合
- 事件委托、几何回流、输入法合成保护、深树上限、`installChunked` 分块装载
- 输出端口抽象：核心不碰 DOM，单测用假宿主，浏览器适配器是唯一碰 DOM 的文件

**组件契约**（`schema/tree/kinds.json` → 生成）

- 引擎带 18 个核心组件：`app` `column` `row` `grid` `list` `text` `button` `input` `textarea` `checkbox` `select` `image` `link` `radio` `spinner` `modal` `tabs` `tab`
- `@hanyang06/components-basic` 带 10 个基础组件：`card` `item` `panel` `split` `table` `date` `popover` `drawer` `toast` `skeleton`
- 引擎和 SDK 共用同一份字段类型；settings 里出现契约外字段，引擎当场报错
- 业务组件由应用通过 `EngineOptions.kinds` 提供，样式自己带

**SDK**（`packages/sdk-ts`）

- 造节点（id 出生时发）、排 order、组装文档；settings 字段平铺，不用套一层
- 每种 kind（含基础组件包的 `sdk.card`）一个带类型的方法，从 `kinds.json` 生成
- 消息协议：install / insert / replace / move / patch / remove / data / activate，每条可带 base 版本
- 收引擎推回来的 event / fault / resync / geometry
- 不求值：数据怎么变成节点，是引擎的事
- 另有高层层（`Handle` / `Ui` / `App` / `Router` / 布局组件）：**实验状态**，见 [docs/status.md](docs/status.md)

**远程驱动**

- SDK 在 Node 里，引擎在浏览器里，只交换 JSON：`npm run remote` → http://127.0.0.1:5182/
- `npm run verify:remote` 用真浏览器验一遍「服务端发树 → 点击回服务端 → 数据回来」
- `npm run remote:sse` 是同一协议的 SSE + POST 远程样例（无 WebSocket）→ http://127.0.0.1:5183/
- `npm run verify:remote-sse` 验 install / data / event / geometry / viewport / 断线重连与 resync
- `packages/sdk-py` 是 Python 版 SDK，`npm run verify:py` 验跨语言
- 见 [docs/design/remote.md](docs/design/remote.md)

**验收**

- 单测跑在假宿主上，不需要浏览器、也不需要先 build：`npm test`（具体条数以输出为准）
- 端到端脚本跑真浏览器：`verify`、`verify:remote`、`verify:remote-sse`、`verify:hydration`、`verify:theme`、`verify:notes`、`verify:gallery`、`verify:responsive`、`verify:foundation`、`verify:enter-leave`、`verify:composition`、`verify:image`、`verify:event-payload`、`verify:py`；一次跑完用 `verify:all`
- 安全扫描走 GitHub 原生 CodeQL（default setup，`security-extended`），告警在 [Security → Code scanning](https://github.com/HanYang06/NLFramework/security/code-scanning) 查看
- 每项能力的实现状态、验证证据与缺口见 [docs/status.md](docs/status.md)

## 快速开始

需要 Node >= 22、npm >= 10（见 `.nvmrc`）。

```bash
npm ci
npm run build      # 生成组件契约 + 编译全部 workspace 包（apps 与 e2e 需要；单测不需要）
npm test           # 单测（假宿主，不需要浏览器，也不需要 dist）
npm run check      # 一条命令跑完 CI 的静态检查 + 覆盖率
npm run check:perf # 确定性协议负载守卫（renderer counts / 消息数 / 字节数）
npm run check:sse-sessions # Node 多会话 SSE 隔离 / 断连 / 重连 / resync 专项
npm run bench:server # Node 协议级 SSE+POST 并发基准（无浏览器；手动/同机基线）
npm run demo       # http://127.0.0.1:5180/apps/demo/ 和 /apps/gallery/
npm run verify     # 真浏览器端到端（需要本机 Edge / Chrome，或用 NL_BROWSER 指定）
npm run remote     # 远程驱动样例（SDK 在 Node，引擎在浏览器）→ http://127.0.0.1:5182/
npm run verify:remote
npm run remote:sse  # SSE + POST 远程样例（无 WebSocket）→ http://127.0.0.1:5183/
npm run verify:remote-sse
npm run verify:theme
npm run verify:notes # 高层层示例（createApp + Router）的端到端
npm run verify:gallery # 组件展台 smoke（空页面必须失败）
npm run verify:responsive # 三档视口 + 盒模型 + 容器查询
npm run verify:foundation # 基础契约：载荷、焦点、a11y、slot/grid + axe
npm run verify:a11y # 七个 app 入口 axe WCAG 2 A/AA 审计（0 违规）
npm run verify:mobile # iPhone 13 WebKit / Pixel 5 Chromium 设备描述符模拟基线
npm run verify:browsers # Firefox / WebKit 重跑 demo / foundation / notes / gallery 关键路径
npm run verify:enter-leave # enter/leave 只触发目标节点的真浏览器回归
npm run verify:composition # 文本类 kind 与 layout 子节点共存的真浏览器回归
npm run verify:image # image 的 srcset/sizes/loading/fetch_priority 字段回归
npm run verify:event-payload # relatedTargetId / pointerenter / pointerleave 回归
npm run verify:pack # 把运行时包 npm pack 成 tarball，装进干净工程验证 import / 类型 / CSS 导出
npm run verify:scaffold # 脚手架验收：tarball 装 create 包 → 生成 js/ts 工程 → 安装 → build → 真浏览器点一遍
npm run verify:py  # Python 造树 → JS 引擎渲染；并构建 wheel 在干净 venv 安装，需要 Python ≥ 3.10 与 uv（或 NL_PYTHON 指定解释器）
npm run verify:ssr # SSR 示例：禁用 JS 读正文 + 启用 JS 普通 install 重建
npm run hydration:build # 生成 apps/hydration/dist/index.html
npm run verify:hydration # Hydration：延迟脚本保留用户输入/焦点，认领同一 DOM；不匹配回退
npm run ssr:build  # 生成 apps/ssr/dist/index.html（可配合 npm run demo 查看）
npm run verify:static-tree # 静态 tree：确定性产物、浏览器可加载、坏树构建失败
npm run static-tree:build  # 生成 apps/static-tree/dist/tree.json
npm run verify:all # 浏览器验收脚本顺序跑（NL_SKIP_PY=1 可跳过 Python）
```

`verify` 系列依赖 `npm run build` 的产物；找不到浏览器时会以退出码 2 提示设置 `NL_BROWSER`。`verify:browsers` / `verify:mobile` 需要 Playwright 的 Firefox / WebKit：先跑 `node node_modules/playwright-core/cli.js install firefox webkit`，或设置 `NL_FIREFOX` / `NL_WEBKIT` 指向可执行文件（`NL_ENGINE=firefox|webkit` 也能单独把现有 verify 脚本换引擎跑）。

浏览器 app 的 import map 需要同时映射 `@hanyang06/engine` 与 `@hanyang06/protocol`：引擎运行时从 protocol 读取共享事件表等值导出。

## 脚手架

在空目录生成一个 JS 或 TS + Vite 工程（发布状态见 [docs/status.md](docs/status.md)）。在终端里直接运行会问目录和模板：

```bash
npm create nlframework@latest
```

也可以先把目录给它：`npm create nlframework@latest my-app`。在 CI / 管道里（或传 `--yes`）不提问；要 TypeScript 就传 `-- --template ts`，目录名不能当 npm 包名时用 `-- --name my-package` 指定包名。例如：

```bash
npm create nlframework@latest my-app -- --template ts --name my-app
```

目录默认 `nlframework-app`；目标目录必须为空或不存在。

## 脚本

| 脚本                                                                    | 做什么                                                   |
| ----------------------------------------------------------------------- | -------------------------------------------------------- |
| `npm run gen`                                                           | 从 `schema/tree/kinds.json` 生成引擎与 SDK 的契约代码    |
| `npm run build`                                                         | gen + `tsc -b` 编译全部 workspace 包（项目引用决定顺序） |
| `npm run clean`                                                         | 删掉 dist、tsbuildinfo、覆盖率与测试产物                 |
| `npm run typecheck`                                                     | `tsc -b` + 测试 tsconfig 类型检查                        |
| `npm run check` / `check:ci`                                            | 本地一条龙 / clean 后的 CI 一条龙                        |
| `npm test` / `test:coverage`                                            | 单测 / 单测 + 覆盖率门槛                                 |
| `npm run test:py`                                                       | Python SDK 的 stdlib 单测                                |
| `npm run lint` / `npm run format`                                       | ESLint / Prettier                                        |
| `npm run demo`                                                          | 静态 demo 服务器（demo 与 gallery）                      |
| `npm run verify`                                                        | 真浏览器端到端（demo 的功能与窗口化）                    |
| `npm run verify:remote` / `verify:theme` / `verify:notes` / `verify:py` | 远程驱动 / 主题切换 / 高层层示例 / 跨语言与 wheel 安装   |
| `npm run remote:sse` / `verify:remote-sse`                              | SSE + POST 远程样例 / 真浏览器验收                       |
| `npm run verify:responsive`                                             | 响应式示例：390 / 900 / 1180 三档 + 盒模型 + 容器查询    |
| `npm run verify:foundation`                                             | 基础契约真浏览器验收 + axe 0 critical                    |
| `npm run verify:a11y` / `verify:mobile` / `verify:browsers`             | 七入口 axe 审计 / 设备模拟 / Firefox + WebKit 关键路径   |
| `npm run verify:ssr` / `ssr:build`                                      | SSR 首屏 no-JS/JS 验收 / 生成静态示例页                  |
| `npm run verify:hydration` / `hydration:build`                          | Hydration 真浏览器接管 / 生成 hydration 示例页           |
| `npm run verify:static-tree` / `static-tree:build`                      | 静态 tree 产物/浏览器加载验收 / 生成树文件               |
| `npm run verify:pack`                                                   | 发布物验收：tarball 干净安装 + import / 类型 / CSS       |
| `npm run verify:scaffold`                                               | 脚手架验收：生成 JS+Vite 工程并真浏览器走查              |
| `npm run verify:all`                                                    | 浏览器验收脚本顺序跑（`NL_SKIP_PY=1` 跳过 Python）       |
| `npm run shot`                                                          | 给 gallery 截一张图                                      |
| `npm run bench`                                                         | 性能基准（装载、更新、窗口化、map）                      |
| `npm run nl`                                                            | 列组件目录：list / find / tree 三个子命令                |
| `npm run check:themes`                                                  | 主题 CSS 与 tokens 一致性                                |
| `npm run check:docs`                                                    | 文档防腐：禁用计数、死链、状态表编号                     |
| `npm run check:api` / `check:publint` / `check:knip` / `check:packages` | API Extractor 报告 / publint / knip / workspace 包清单   |
| `npm run update:api`                                                    | 有意变更公共 API 后更新 API Extractor 报告               |

## 目录

```
schema/tree/            树格式：JSON Schema、kinds、合法/非法样本
packages/protocol/      树格式与消息协议的唯一定义（引擎和 SDK 都从这里取类型）
packages/engine/        引擎（运行时零依赖）
  src/host.ts           输出端口
  src/kinds.ts          核心组件的 DOM 结构与更新
  src/generated/        从 kinds.json 生成（不要手改）
  src/store.ts          平表：id → 记录
  src/render.ts         树 → DOM 的唯一一条路
  src/engine.ts         四种更新 + 换页
  src/host-dom.ts       浏览器适配器
  styles/base.css       核心组件的基础样式
  test/                 单测
packages/components-basic/  10 个基础组件与样式
packages/theme/         主题控制器、dark/light 与 tokens
packages/sdk-ts/        SDK（造树 + 8 条消息 + 实验中的高层层）
packages/nlframework/   聚合安装入口：重导出 + 子路径 + 合并样式
packages/create-nlframework/  npm 脚手架（create 包 + 模板）
packages/sdk-py/        Python 版 SDK
apps/demo/              功能 demo
apps/gallery/           组件展台
apps/remote/            远程驱动样例（Node + WebSocket）
apps/remote-sse/        远程驱动样例（SSE + fetch POST，无 WebSocket）
apps/hydration/         Hydration 示例：SSR HTML → Engine.hydrate 接管
apps/notes/             高层层示例：createApp + Router + Handle
apps/responsive/        响应式示例：页面骨架、盒模型、容器查询、auto-fill 网格
docs/                   内部文档：reference/ 契约、design/ 取舍、process/ 流程、history/ 记录
tools/                  gen-kinds / serve / verify* / shot / bench / nl / check-*
.github/workflows/      CI：check（Linux）+ e2e（Windows）
```

## 设计要点

- **一个表示**：只有树和 DOM，不编 HTML、不引 vdom（[docs/design/one-representation.md](docs/design/one-representation.md)）
- **四种更新**：数据最省、单节点、局部树、根树最稳；失败就跳级回退（[docs/design/update-and-fallback.md](docs/design/update-and-fallback.md)）
- **换页是一棵骨架树上换几个位置**，换下来的收着不销毁（[docs/design/engine-core.md](docs/design/engine-core.md)）
- **不引入状态管理**：状态在数据里，引入就是两套真相（[docs/design/tech-stack.md](docs/design/tech-stack.md)）
- **响应式**：浏览器算布局、引擎回传视口；断点与容器查询的口径见 [docs/reference/responsive.md](docs/reference/responsive.md)

## 接下来做什么

- 每项能力的实现状态、证据与缺口：[docs/status.md](docs/status.md)
- 还没完成的待办与验收标准：[docs/backlog.md](docs/backlog.md)（已完成项归档在 [docs/history/backlog-archive.md](docs/history/backlog-archive.md)）
- 全部文档的入口：[docs/README.md](docs/README.md)

## 前人踩过的坑

每一条都是从别的框架身上抄来的教训，另外记了我们自己踩的：见 [docs/history/pitfalls.md](docs/history/pitfalls.md)。

## API

引擎、Host、Kind、SDK、协议、错误码与实验层从 [docs/reference/api.md](docs/reference/api.md) 进入。

## 给 AI 的 Skill

让 AI 直接加载使用说明：[docs/skills/nlframework/SKILL.md](docs/skills/nlframework/SKILL.md)。共两个篇章：JavaScript / TypeScript 与 Python。

## 许可

MIT，见 [LICENSE](LICENSE)：使用、修改、分发与二次开发都免费，保留版权与许可声明即可。

发布与 npm 脚手架的当前进度见 [docs/status.md](docs/status.md)，待办与验收见 [docs/backlog.md](docs/backlog.md)，发布流程见 [docs/process/release.md](docs/process/release.md)，发布记录见 [GitHub Releases](https://github.com/HanYang06/NLFramework/releases)。六个运行时包也镜像在 GitHub Packages（需要 GitHub token），安装方式见 [docs/process/release.md](docs/process/release.md)。

## 参与

- 贡献指南：[CONTRIBUTING.md](CONTRIBUTING.md)
- 安全问题：[SECURITY.md](SECURITY.md)
- 行为准则：[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
