# 响应式

引擎不做布局算法，也不在运行时做断点求值。响应式分给四块，各管各的：

| 谁           | 负责                                                    | 不负责                   |
| ------------ | ------------------------------------------------------- | ------------------------ |
| 浏览器       | flex / grid 计算、媒体查询、容器查询、DPI、输入法、滚动 | —                        |
| 引擎         | 把 `slot` 落成 CSS、回传视口、提供移动端基线            | 不判断断点、不做条件渲染 |
| SDK / 服务端 | 用 `BREAKPOINTS` / `breakpointOf` 决定发哪棵树          | 不碰 DOM、不写 CSS       |
| 应用 CSS     | 页面骨架、组件内部的具体排布                            | 不重复实现断点引擎       |

## 三层响应式

| 层       | 例子                             | 用什么                                   |
| -------- | -------------------------------- | ---------------------------------------- |
| 页面骨架 | 手机把侧栏收成主区下方的横条     | 视口媒体查询（`@media (width < 640px)`） |
| 区块排列 | 卡片从 4 列变 1 列               | CSS Grid 的 `auto-fill` / `minmax()`     |
| 组件内部 | 卡片窄的时候标题换行、按钮换位置 | 容器查询（`.nl-cq` + `@container`）      |

服务端驱动的应用还有一层：同一份数据，不同设备发不同的树。这一层靠视口消息（见下），不靠 CSS。

## 断点

| 名字 | 宽度       | 典型设备            |
| ---- | ---------- | ------------------- |
| `sm` | < 640      | 手机                |
| `md` | 640 – 1023 | 平板 / 大屏手机横屏 |
| `lg` | ≥ 1024     | 桌面                |

- JS 侧只有一份常量：`BREAKPOINTS`（`{ md: 640, lg: 1024 }`）与 `breakpointOf(width)`，在 `packages/sdk-ts/src/breakpoints.ts`。
- CSS 侧必须写同样的字面量：CSS 自定义属性不能出现在 `@media` 条件里，所以不要指望 `var(--nl-bp)`。
- 用 range 语法，不要写 `639.98px`：

```css
@media (width < 640px) {
  /* 手机 */
}
@media (width >= 1024px) {
  /* 桌面 */
}
```

- 两边是否一致由 `packages/sdk-ts/test/responsive.test.ts` 核对：包里所有 `@media` 的宽度阈值都必须属于 `BREAKPOINTS`。

## 布局字段（slot）

节点上的尺寸和布局覆盖都走 `slot`，字段、CSS 对应关系和与组件默认值的优先级见 [slot.md](slot.md)。尺寸可以直接写 CSS 字符串，例如 `size: { width: "min(100%, 420px)" }`。引擎不根据断点改 `slot`；按视口换结构由服务端决定。

## 视口协议

浏览器适配器把窗口尺寸报给引擎，引擎再原样发给外面：

```ts
// 引擎 → 外面；和 geometry 一样是旁路消息，不推进版本
{ t: "viewport", width, height, dpr, orientation: "portrait" | "landscape" }
```

接线：

```ts
const stop = observeViewport(engine); // 默认立刻报一次，之后 resize 一帧内合并
engine.reportViewport(readViewport()); // 需要自己控制时机时，手动报一次
```

服务端（SDK 在 Node 里）注册回调：

```ts
sdk.onViewport((v) => {
  // v.width / v.height / v.dpr / v.orientation
  if (v.width < 640) sdk.install(mobileDoc());
  else sdk.install(desktopDoc());
});
```

### 重连时的顺序

传输连接刚建立、尚不能发送时（WebSocket 在 CONNECTING、SSE 的 EventSource 连接建立前），这时发视口会被丢掉。远程示例（WebSocket 与 SSE+POST）的做法是：

1. `observeViewport(engine, { immediate: false })` 只接 resize；
2. 收到引擎的第一条 `version` 回执后，再 `engine.reportViewport(readViewport())`；
3. 每次重连重置这个标记。

这样服务端一定先拿到 `install` 的版本，再收到视口，不会因为 `base` 过期触发 resync。

## Grid 与定位

- 核心 `grid` kind 写 `display: grid` 与 `grid-template-columns/rows/areas`、`grid-auto-flow/rows/columns`；setting 名是 `columns` / `rows` / `areas` / `auto_flow` / `auto_rows` / `auto_columns`。值直接是 CSS 字符串，可写 `repeat(auto-fill, minmax(200px, 1fr))`。
- SDK 布局包的 `GridDef` 用核心 grid kind，默认列为 `repeat(auto-fill, minmax(200px, 1fr))`；应用仍可用自己的 class / CSS 作逃生口（例如媒体查询 gap）。
- 子项的 `gridArea` / `gridColumn` / `gridRow` / `justifySelf` 和 `position` / `top` / `right` / `bottom` / `left` / `zIndex` 都在 `slot` 里，见 [slot.md](slot.md)。

## 容器查询

组件内部按自己拿到的宽度变，不看视口。显式给容器加 `class: "nl-cq"`：

```css
.nl-cq {
  /* 引擎已经提供的规则，等价于 */
  container-type: inline-size;
}
@container (width < 480px) {
  .my-card {
    flex-direction: column;
  }
}
```

`container-type: inline-size` 会带来 containment 副作用（固定定位后代的锚点可能变），所以引擎不默认给所有容器加，必须显式加 `nl-cq`。

## 移动端基线

`packages/engine/styles/base.css` 里已经有的规则：

- hover 样式包在 `@media (hover: hover)` 里，触摸屏不会粘住；
- `@media (pointer: coarse)`：按钮 / 标签页 / 输入 / 下拉 / 复选 / 单选最小高度 44px，输入字号 16px（避免 iOS 聚焦放大）；
- 模态高度用 `100dvh`（先写 `100vh` 回退），底部留 `env(safe-area-inset-bottom)`；
- `[data-scroll]` 加 `overscroll-behavior: contain`，滚动链不传染给页面；
- `.nl-tabs` 允许横向滚动；`.nl-app` 设 `text-size-adjust: 100%`；
- `prefers-reduced-motion: reduce` 时停掉 spinner 动画。

## 书写方向（RTL）

节点字段 `dir: "ltr" | "rtl" | "auto"` 会写到元素的 `dir` 属性并继承到子树；缺省时不写属性，跟随外层 DOM。`engine.patch(id, { dir: "rtl" })` 可以动态切换，`unset: ["dir"]` 回到继承。

- flex row 与 grid 的自动放置按 `direction` 翻转：RTL 下第一项在右侧；内置按钮的 `text-align` 使用逻辑值 `start`。
- 布局代码优先写 logical properties（如 `margin-inline-start`、`padding-inline`），不要写死 left / right。`slot.left` / `slot.right` 仍是物理值，需要按方向摆放时用 class CSS 或 `dir` 选择器。
- 在 `TreeDocument.root` 上设 `dir` 即可覆盖整棵树；嵌套节点可自己再声明 `dir`。
- `tools/verify-responsive.mjs` 的 RTL 探针验证属性、继承、计算后的 `direction` 和首项位置。

## 真机走查结论

本轮环境（Windows 11，2026-12-15）没有可用的物理 iPhone / Android 设备，也没有 adb、Android SDK 或设备云凭据，**所以没有执行 iOS Safari / Android Chrome 的真机走查，不能给出真机通过结论**。

可复跑的近似检查是 `npm run verify:mobile`，它用 Playwright 的设备描述符模拟：

- iPhone 13 描述符 + Playwright WebKit 27.2：`pointer: coarse` 命中；390px 视口下 `.nl-page__body` 变成 column、网格 1 列、无横向溢出；demo 的输入字号 16px，可见按钮与输入的最小高度 44px；无 JS 报错。
- Pixel 5 描述符 + Chromium：393px 视口下同一组检查通过。

设备描述符模拟不等同真机。仍待在物理设备上复核：iOS Safari 的 `100dvh` / safe-area / 虚拟键盘与缩放，Android Chrome 的返回键、触摸滚动惯性与真实触摸延迟。`tools/verify-mobile.mjs` 只覆盖可自动化的媒体查询和移动端基线样式。

## 验收

```bash
npm test                  # 断点 / 盒模型 / 视口 / 新 kind 的单测
npm run verify:responsive # 390 / 900 / 1180 三档 + 计算样式 + 容器查询
npm run verify:remote     # Node 里的 SDK 真的收到视口并改树
npm run verify:foundation # 基础契约 / 计算样式 / accessibility 浏览器门禁
npm run verify:a11y       # 七个 app 入口的 axe 审计
npm run verify:mobile     # iPhone 13 WebKit / Pixel 5 Chromium 设备描述符模拟
npm run verify:browsers   # Firefox / WebKit 关键路径
npm run check:docs
```

示例应用在 `apps/responsive/`：Page / Section / Grid 来自 `layoutPackage`，盒模型探针、容器查询探针和 auto-fill 网格各一块。

## 已知边界

- 不做树级条件渲染（`slot.responsive`）：结构分叉由服务端按视口决定。
- table、date、popover、drawer、toast、skeleton 已在基础组件包提供，见 [kinds.md](kinds.md)。
- 物理真机走查未执行（本轮无设备）；WebKit / Chromium 的设备描述符模拟只能近似覆盖 `pointer: coarse` 和基线样式，结论见上面的「真机走查结论」。
- 打印样式、`prefers-contrast` / `forced-colors` 未处理。

未完成的工作统一记在 [backlog.md](../backlog.md)。
