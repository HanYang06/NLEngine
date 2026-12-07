# NLEngine

一棵树 + 四种更新方式。输入是可序列化的树，输出是 DOM。

## 快速开始

```bash
npm install
npm run build      # 生成组件契约 + 编译引擎和 SDK
npm test           # 引擎单测（假宿主，不需要浏览器）
npm run demo       # http://127.0.0.1:5180/apps/demo/ 和 /apps/gallery/
npm run verify     # 用本机 Edge 跑一遍端到端
npm run remote     # 远程驱动样例（SDK 在 Node，引擎在浏览器）
npm run verify:remote
npm run verify:py       # Python 造树 → JS 引擎渲染
```

## 现在有什么

**引擎**（`packages/engine`，运行时零依赖）

- 装一棵树：id 镜像到 `data-nl-id`，元素和节点一一对得上
- 四种更新：整棵树 / 局部树 / 单节点 / 数据
- 换页不重建：切走是摘下来收着，切回来是同一批元素
- 列表由数据展开：数据加一条只建一张卡
- 输出端口抽象：核心不碰 DOM，单测用假宿主，浏览器适配器是唯一碰 DOM 的文件

**组件契约**（`schema/tree/kinds.json` → 生成）

- 11 个核心组件，引擎和 SDK 共用同一份名单与字段类型；业务组件由应用自己提供
- settings 里出现契约外字段，引擎当场报错
- 组件库自带基础样式 `packages/engine/styles/base.css`

**SDK**（`packages/sdk-ts`）

- 造节点（id 出生时发）、排 order、组装文档；settings 字段平铺，不用套一层
- 每种 kind 一个带类型的方法（`sdk.button({ text })`），从 `kinds.json` 生成
- 消息协议：install / replace / patch / remove / data / activate，每条可带 base 版本
- 收引擎推回来的 event / fault / resync
- 不求值：数据怎么变成节点，是引擎的事

**远程驱动**

- SDK 在 Node 里，引擎在浏览器里，只交换 JSON：`npm run remote` → http://127.0.0.1:5182/
- `npm run verify:remote` 用真浏览器验一遍"服务端发树 → 点击回服务端 → 数据回来"
- `packages/sdk-py` 是 Python 版 SDK，`npm run verify:py` 验跨语言
- 见 [docs/remote.md](docs/remote.md)

**验收**

- 64 个单测：树格式 / 装载 / 排序 / 单节点 / 替换子树 / 数据展开 / 换页 / 事件 / 组件契约
- 9 项端到端：真浏览器里验「换页不新建元素」「换回来是同一元素」「数据加一条只建 5 个元素」

## 前人踩过的坑

每一条都是从别的框架身上抄来的教训，逐条对照过：见 [docs/pitfalls.md](docs/pitfalls.md)。

## API

引擎、Host、Kind、SDK、协议、错误码都在 [docs/api.md](docs/api.md)。

## 目录

```
schema/tree/            树格式：JSON Schema、kinds、合法/非法样本
packages/engine/        引擎
  src/host.ts           输出端口
  src/kinds.ts          核心组件的 DOM 结构与更新
  src/generated/        从 kinds.json 生成（不要手改）
  src/store.ts          平表：id → 记录
  src/render.ts         树 → DOM 的唯一一条路
  src/engine.ts         四种更新 + 换页
  src/host-dom.ts       浏览器适配器
  styles/base.css       组件库基础样式
  test/                 单测
packages/sdk-ts/        SDK 骨架（契约类型同样来自 kinds.json）
apps/demo/              功能 demo
apps/gallery/           组件展台
docs/                   设计与决策记录
tools/                  gen-kinds / serve / verify / shot
.github/workflows/      CI：gen → typecheck → lint → format:check → test
```

## 还没做

**引擎**

- 窗口化：`collection.window = { itemHeight }`，五万条里只渲染看得见的那几十个（见 [docs/windowing.md](docs/windowing.md)）
- 集合可以是数组，也可以是 **map 形态**（以 id 为键）：五万条里改一条 0.294ms（见 [docs/data-shape.md](docs/data-shape.md)）
- 输入法：合成期间不写 value
- 几何回流：滚动时把位置和尺寸报给外面；窗口尺寸变化用 `observeResize` 重新报
- 深树有上限（默认 1000 层），超了明确报错，不会递归爆栈
- `installChunked` 分块挂载大树，每 500 个节点让出一次主线程
- 帧合并：一帧里来多条消息会提交多次（因为引擎不读布局，浏览器本来就会合并样式/布局，真实收益比预想的小；只浪费了重复写入）
- `node.emit` / `node.source` 是保留字段，还没有行为

**SDK**

- 没有独立的传输通道实现（现在同进程直连；接 WebSocket 只要换一行）

**还没接的**

- resize 还没回流（scroll 已经有了）

**业务**

- 业务组件还没定义：引擎只带 11 个核心，等真实界面出来再按需要加
