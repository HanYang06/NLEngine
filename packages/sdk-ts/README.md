# @nl/sdk

NLFramework 的 TypeScript 客户端：**造树、发消息、收消息**。
引擎在浏览器里，SDK 可以在浏览器，也可以在 Node —— 两边只交换 JSON。

SDK **不求值**：数据怎么变成节点，是引擎的事。

> 当前 `0.0.1`，仓库内部包（`private: true`），还没发布到 npm；下面是发布后也成立的用法。

## 装

```bash
# 发布后
npm i @nl/sdk @nl/engine @nl/components-basic @nl/theme
```

仓库内开发直接用 workspace：先 `npm run build`，`apps/*` 直接 import `packages/*/dist`。

## 30 秒

```ts
import { Engine, DomHost, bindEvents, observeResize } from "@nl/engine";
import { Sdk } from "@nl/sdk";

const host = new DomHost();
const container = document.getElementById("app")!;
const engine = new Engine({ host, container });
const sdk = new Sdk();

// 同进程直连；换成 WebSocket 就是远程驱动
sdk.connect((m) => engine.receive(m));
engine.onOutbound((m) => sdk.receive(m));

const doc = sdk.document(
  sdk.app({
    layout: [
      sdk.column({
        layout: [
          sdk.text({ text: "你好", kind: "title" }),
          sdk.button({ text: "保存", on: { click: "action.save" } }),
        ],
      }),
    ],
  }),
);

sdk.install(doc);
bindEvents(container, engine, host);
observeResize(container, engine);
```

settings 字段是**平铺**的：`button({ text, variant, on })`，不用套一层 `settings`。

样式包也单独引：

```ts
import "@nl/engine/styles.css";
import "@nl/components-basic/styles.css";
import "@nl/theme/themes/dark.css";
```

## 消息

发：`install` / `insert` / `replace` / `move` / `patch` / `remove` / `data` / `activate`。每条自动带 `base`（已确认版本 + 在途条数），异步通道连发不会 stale。

收：`onEvent` / `onFault` / `onResync` / `onGeometry` / `onViewport`，各自返回退订函数，另有对应的 `offX`。

## 断点

`BREAKPOINTS`（`{ md: 640, lg: 1024 }`）与 `breakpointOf(width)`：服务端拿到引擎回传的视口后，用它决定发哪棵树。

## 高层层（实验）

`createUi` / `Handle` / `createApp` / `Router` / `layoutPackage` 也在包里，但没有稳定性承诺；`apps/notes` 与 `apps/responsive` 在用。
布局组件的样式单独引入：

```ts
import "@nl/sdk/styles.css";
```

## 结构

```
src/index.ts                Sdk、消息、订阅、断点导出
src/handle.ts / ui.ts       句柄树与组件工厂
src/app.ts                  壳 + 路由
src/generated/              从 schema/tree/kinds.json 生成（不要手改）
styles/layout.css           布局组件样式（@nl/sdk/styles.css）
```

## 验收

```bash
npm test                  # SDK 单测（假宿主）
npm run verify:notes      # 高层层 dogfood（createApp + Router）
npm run verify:responsive # 布局组件 + 三档视口
```

协议、组件契约与设计口径见仓库 `docs/`：`api.md`、`kinds.md`、`responsive.md`。
