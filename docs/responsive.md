# 响应式：谁算、谁传、谁表达

这个引擎不实现布局算法，也不实现断点求值。响应式拆成四件事，各归各的：

| 谁           | 负责什么                                                | 不做什么                 |
| ------------ | ------------------------------------------------------- | ------------------------ |
| 浏览器       | flex / grid 计算、媒体查询、容器查询、DPI、输入法、滚动 | —                        |
| 引擎         | 把 `slot` 落成 CSS 变量、回传视口、提供移动端基线       | 不判断断点、不做条件渲染 |
| SDK / 服务端 | 用 `BREAKPOINTS` / `breakpointOf` 决定发哪棵树          | 不碰 DOM、不写 CSS       |
| 应用 CSS     | 页面骨架、组件内部的具体排布                            | 不重复实现断点引擎       |

一句话：**尺寸计算是浏览器的，按尺寸换结构是服务端的，样式分叉是 CSS 的。**

## 三层响应式

| 层       | 例子                             | 用什么                                   |
| -------- | -------------------------------- | ---------------------------------------- |
| 页面骨架 | 手机把侧栏收成主区下方的横条     | 视口媒体查询（`@media (width < 640px)`） |
| 区块排列 | 卡片从 4 列变 1 列               | CSS Grid 的 `auto-fill` / `minmax()`     |
| 组件内部 | 卡片窄的时候标题换行、按钮换位置 | 容器查询（`.nl-cq` + `@container`）      |

服务端驱动的应用还有一层：**同一份数据、不同设备发不同的树**。这一层靠视口消息（见下），不靠 CSS。

## 断点

| 名字 | 宽度       | 典型设备            |
| ---- | ---------- | ------------------- |
| `sm` | < 640      | 手机                |
| `md` | 640 – 1023 | 平板 / 大屏手机横屏 |
| `lg` | ≥ 1024     | 桌面                |

- JS 侧只有一份常量：`BREAKPOINTS`（`{ md: 640, lg: 1024 }`）与 `breakpointOf(width)`，在 `packages/sdk-ts/src/breakpoints.ts`。
- CSS 侧必须写**同样的字面量**：CSS 自定义属性不能出现在 `@media` 条件里，所以不要指望 `var(--nl-bp)`。
- 用 range 语法，不要写 `639.98px`：

```css
@media (width < 640px) {
  /* 手机 */
}
@media (width >= 1024px) {
  /* 桌面 */
}
```

- 两边是否一致由 `packages/sdk-ts/test/responsive.test.ts` 机械核对：包里所有 `@media` 的宽度阈值都必须属于 `BREAKPOINTS`。

## 盒模型（`slot`）

节点级覆盖只做布局字段；数字按 px，字符串原样进 CSS（`%`、`clamp()`、`min()` 都可以）：

| `slot` 字段                                       | CSS 变量                                   | 说明                                                              |
| ------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------- |
| `size.width/height`                               | `--nl-w` / `--nl-h`                        | 宽高，所有 kind 都消费                                            |
| `minSize.*` / `maxSize.*`                         | `--nl-min-w/h` / `--nl-max-w/h`            | 最小 / 最大尺寸                                                   |
| `padding`                                         | `--nl-pad`                                 | 内边距                                                            |
| `margin` / `aspectRatio` / `overflow`             | 元素级样式                                 | 外边距、宽高比、可见/裁剪；`overflow` 取 visible/hidden/clip/auto |
| `gap`                                             | `--nl-gap`                                 | 容器间距                                                          |
| `grow` / `shrink` / `basis`                       | `--nl-grow` / `--nl-shrink` / `--nl-basis` | flex 子项；前两个无量纲                                           |
| `flow` / `justify` / `items` / `align` / `scroll` | `data-*`                                   | 排布与滚动                                                        |

规则：

- 引擎树里的节点默认 `box-sizing: border-box`、`padding: 0`，省得业务 CSS 各自重置。
- `slot` 的盒模型字段现在以元素级实际 CSS 属性写入（同时保留 `--nl-*` 变量给组件默认值），所以 `slot` 声明会压过 `.nl-app`、`.nl-image` 和 coarse 媒体规则等 kind 默认，不会被 `:where` 的低特异度吃掉。
- 节点级 `hidden: true` 是不销毁节点的隐藏开关（`data-nl-hidden` + `display:none !important`）。
- 组件默认值写在 `var(--nl-*, 默认值)` 里：节点没给值就用默认值，给了就覆盖，不需要提高选择器优先级。
- 颜色、圆角、定位、阴影不在 `slot` 里——那些归 kind 的 CSS；`class` 是逃生口。
- 尺寸字符串是响应式的第一层手动挡：`size: { width: "min(100%, 420px)" }`。

## 视口协议

浏览器适配器把窗口尺寸报给引擎，引擎再原样发给外面：

```ts
// 引擎 → 外面；和 geometry 一样是旁路消息，不推进版本
{
  t: ("viewport", width, height, dpr, orientation);
}
```

接线：

```ts
const stop = observeViewport(engine); // 默认立刻报一次，之后 resize 一帧内合并
const vp = readViewport(); // { width, height, dpr }
client.reportViewport(vp); // 需要手动控制时机时（例如通道还没 OPEN）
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

WebSocket 刚建好时还在 CONNECTING，这时发视口会被丢掉。远程示例的做法是：

1. `observeViewport(engine, { immediate: false })` 只接 resize；
2. 收到引擎的第一条 `version` 回执后，再 `engine.reportViewport(readViewport())`；
3. 每次重连重置这个标记。

这样服务端一定先拿到 `install` 的版本，再收到视口，不会因为 `base` 过期触发 resync。

## Grid 与定位

- 核心 `grid` kind 写 `display:grid` 与 `grid-template-columns/rows/areas`、`grid-auto-flow/rows/columns`；setting 名为 `columns` / `rows` / `areas` / `auto_flow` / `auto_rows` / `auto_columns`。值直接是 CSS 字符串，可写 `repeat(auto-fill, minmax(200px, 1fr))`。
- slot 子项放置：`gridArea` / `gridColumn` / `gridRow` / `justifySelf`；定位：`position` / `top` / `right` / `bottom` / `left` / `zIndex`。
- SDK 布局包的 `GridDef` 已改用核心 grid kind，默认列为 `repeat(auto-fill, minmax(200px, 1fr))`；应用仍可用自己的 class/CSS 作逃生口（例如媒体查询 gap）。响应式仍由浏览器算，不做引擎侧断点求值。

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

`container-type: inline-size` 会带来 containment 副作用（固定定位后代的锚点可能变），所以引擎**不默认**给所有容器加，必须显式 opt-in。

## 移动端基线

`packages/engine/styles/base.css` 里已经有的规则：

- hover 样式包在 `@media (hover: hover)` 里，触摸屏不会粘住；
- `@media (pointer: coarse)`：按钮 / 标签页 / 输入 / 下拉 / 复选 / 单选 最小高度 44px，输入字号 16px（避免 iOS 聚焦放大）；
- 模态高度用 `100dvh`（先写 `100vh` 回退），底部留 `env(safe-area-inset-bottom)`；
- `[data-scroll]` 加 `overscroll-behavior: contain`，滚动链不传染给页面；
- `.nl-tabs` 允许横向滚动；`.nl-app` 设 `text-size-adjust: 100%`；
- `prefers-reduced-motion: reduce` 时停掉 spinner 动画。

## 验收

```bash
npm test                 # 断点/盒模型/视口/新 kind 的单测
npm run verify:responsive # 390 / 900 / 1180 三档 + 计算样式 + 容器查询
npm run verify:remote     # Node 里的 SDK 真的收到视口并改树
npm run verify:foundation # 基础契约/计算样式/accessibility 浏览器门禁
npm run check:docs
```

示例应用在 `apps/responsive/`：Page / Section / Grid 来自 `layoutPackage`，盒模型探针、容器查询探针和 auto-fill 网格各一块。

## 已知边界

- 不做树级条件渲染（`slot.responsive`）：结构分叉由服务端按视口决定（P4-03 的视口协议就是给这一层用的）。
- RTL / 书写方向：P4-07，未做。
- 表格、日期选择、popover / drawer / toast / skeleton：P4-08，未做。
- 真机走查与 axe 审计：P4-09，未做；`pointer: coarse` 在 headless 里不可靠，移动端规则目前由 CSS 契约测试兜底。
- 打印样式、`prefers-contrast` / `forced-colors`：未纳入本批。
