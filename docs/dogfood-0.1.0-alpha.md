# 外部 dogfood：0.1.0-alpha

2026-12-15，在仓库外新建 `NLFramework-web`（与 NLFramework 仓库同级），只从 npm 安装刚发布的 `@hanyang06/*` 包，把脚手架给的待办页改成一个「NLFramework 任务台」，用来验证设计、看机制是否真的成立。

## 怎么建的

- `npm create nlframework@latest nlframework-web -- --template ts` 从 registry 下载 `create-nlframework@0.1.0-alpha` 并生成工程；随后把目录改名为 `NLFramework-web`。
- `npm install` 从 `registry.npmjs.org` 安装五个 `@hanyang06/*` 包和 `vite` / `typescript`；`package-lock.json` 的 `resolved` 全是 registry URL，没有 `file:` 或 `link:`。
- `npm run build`（`tsc --noEmit && vite build`）通过。
- 把模板改成任务台：集合绑定 + `sdk.data()` 的待办列表、受控输入、回车/按钮添加、勾选完成、`tabs` 筛选、清除已完成；用 `pages` / `activate` 换页；用 `@hanyang06/theme` 的 `createThemeController` 切换 light / dark。应用里只有公开包名，没有引用框架仓库的相对路径。
- 外部项目自己的 git 仓库首个提交：`735bd90`。

## 真浏览器 smoke

外部项目里有 `npm run smoke`（scripts/smoke.mjs，playwright-core 驱动本机 Edge，viewport 1100×900）。这次结果 **ALL PASS**，覆盖：

- 页面渲染、主题控制器加载 light 主题；
- 初始集合 checkbox 数量与统计文字；
- 回车添加任务、添加后输入框清空；
- `sdk.data()` 更新后原有 checkbox 元素被复用（在旧元素上放的探针还在）；
- checkbox 的可访问名称来自绑定的 `label`；
- 勾选任务后统计更新、勾选状态被数据刷新保留；
- 「已完成 / 未完成」筛选各剩下正确的条数；
- 清除已完成；
- 主题切到 dark 并更新按钮文案；
- 换到「关于」页再回来，任务状态仍在；
- 全程 `engine.counters.faults === 0`、`resyncs === 0`，无控制台错误。

## 观察与回填

- 核心的集合展开、受控输入、事件、换页与主题切换按当前文档工作；没有发现渲染结果对不上或元素被整表重建的问题。
- 回填 **P7-01**：集合实例的事件只带 `nodeId` / `targetId`，不带条目 key；dogfood 里只能用绑定到 checkbox 的 `label`（任务标题）反查任务，再靠 `engine.node(nodeId)` 读回 label。标题重名时还得自己加后缀。
- 回填 **P7-02**：脚手架把目标目录名直接当 npm 包名校验，没有 `--name`；`NLFramework-web` 这种带大写的目录名直接报错，只能先生成小写目录再改名。
- 发布工具事实（不是缺陷）：npm 首次发布时 `latest` 与 `alpha` 同时指向 `0.1.0-alpha`；以后发稳定版要手动把 `latest` 移到稳定版。

## 复现

进入外部项目 `NLFramework-web`：

```bash
npm install
npm run build
npm run smoke
```
