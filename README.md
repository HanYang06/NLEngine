# NLEngine

一棵树 + 四种更新方式。输入是可序列化的树，输出是 DOM。

## 快速开始

```bash
npm install
npm run build      # 生成组件契约 + 编译引擎和 SDK
npm test           # 引擎单测（假宿主，不需要浏览器）
npm run demo       # http://127.0.0.1:5180/apps/demo/ 和 /apps/gallery/
npm run verify     # 用本机 Edge 跑一遍端到端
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
- 消息协议：install / replace / patch / remove / data / activate，每条可带 base 版本
- 收引擎推回来的 event / fault / resync
- 不求值：数据怎么变成节点，是引擎的事

**验收**

- 24 个单测：树格式 / 装载 / 排序 / 单节点 / 替换子树 / 数据展开 / 换页 / 事件 / 组件契约
- 9 项端到端：真浏览器里验「换页不新建元素」「换回来是同一元素」「数据加一条只建 5 个元素」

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

- 帧合并：一帧里来多条消息会多次提交 DOM（还没按 rAF 合并）
- 窗口化：`collection.virtual` 在 schema 里，但没实现——现在会明确报错，不是静默忽略
- 换页保状态：切走的页面会丢焦点和滚动位置
- 重排：逐个对齐，还不是最少移动（没有 LIS）
- 事件只有 `click` / `input` 两种委托；其他类型要自己接
- `fault` 只有字符串 code（TREE / STALE），没有结构化错误码表
- `node.emit` / `node.source` 是保留字段，还没有行为

**SDK**

- 没有独立的传输通道实现（现在同进程直连；接 WebSocket 只要换一行）

**业务**

- 业务组件还没定义：引擎只带 11 个核心，等真实界面出来再按需要加
