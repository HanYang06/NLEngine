# JavaScript / TypeScript 篇

JS 和 TS 不需要分两章：同一个 `@hanyang06/sdk` 包、同一套运行时 API。TS 只是多了从 `schema/tree/kinds.json` 生成的类型；下面代码在 `.js` 与 `.ts` 里都能用。先读 [SKILL.md](../SKILL.md) 的共同心智。

## 最快路径：脚手架

```bash
npm create nlframework@latest my-app -- --template ts --yes
cd my-app
npm install
npm run dev
```

把 `--template ts` 换成 `js` 就是 JavaScript 模板。生成工程已经包含依赖、Vite、入口 HTML、一份入口脚本和可运行的待办示例；先读生成的 `main.ts` 或 `main.js`，在那个骨架上改。

## 加进已有项目

不想逐包挑的话，直接装聚合入口：`npm i @hanyang06/nlframework`。它一次带上五个运行时包，子路径 `@hanyang06/nlframework/engine` 等镜像原包完整 API。下面的示例仍按原包路径写，两种安装方式都可用。

```bash
npm i @hanyang06/engine @hanyang06/sdk @hanyang06/protocol
npm i @hanyang06/components-basic @hanyang06/theme   # 用基础组件或主题时
```

`index.html` 里要有挂载点 `<div id="app"></div>`。引入样式：

```ts
import "@hanyang06/engine/styles.css";
import "@hanyang06/components-basic/styles.css"; // 用基础组件包（card / item / panel / split / table / date / popover / drawer / toast / skeleton）时
import "@hanyang06/theme/themes/light.css"; // 不用主题可删
```

## 最小可运行示例

下面是可以直接替换模板入口的完整代码（TS 用 `main.ts`，JS 用 `main.js`）：

```ts
import "@hanyang06/engine/styles.css";
import "@hanyang06/components-basic/styles.css";
import "@hanyang06/theme/themes/light.css";

import { bindEvents, DomHost, Engine, observeResize, observeViewport } from "@hanyang06/engine";
import { basicKinds } from "@hanyang06/components-basic";
import { Sdk } from "@hanyang06/sdk";

const container = document.getElementById("app");
if (!container) throw new Error('index.html 缺少 <div id="app"></div>');

const host = new DomHost();
const engine = new Engine({ host, container, kinds: basicKinds });
const sdk = new Sdk();

// 同进程直连；换成 WebSocket 就是远程驱动
sdk.connect((m) => engine.receive(m));
engine.onOutbound((m) => sdk.receive(m));

let count = 0;
const label = sdk.text({ kind: "muted", text: "点击 0 次" });
const button = sdk.button({ text: "点我", on: { click: "action.add" } });
const root = sdk.app({
  layout: [sdk.column({ slot: { gap: 12 }, layout: [button, label] })],
});

sdk.install(sdk.document(root));
bindEvents(container, engine, host);
observeResize(container, engine);
observeViewport(engine);

sdk.onFault((code, message) => console.error("[NLFramework]", code, message));
sdk.onEvent((event) => {
  if (event.action !== "action.add") return;
  count += 1;
  sdk.patch(label.id, { "settings.text": "点击 " + count + " 次" });
});
```

必须保留的接线：

- `sdk.connect(...)` 加 `engine.onOutbound(...)` 让消息双向流动；跨进程时把它们换成 WebSocket 的 send / onmessage。
- `sdk.install(doc)` 装上第一棵树；之后用 `sdk.data` / `sdk.patch` 更新，不要每次重新 `install`。
- `bindEvents(container, engine, host)` 必须传 `host`；否则输入法合成保护不生效。
- `observeResize(container, engine)` 让滚动容器把几何回流给外面（窗口化列表需要）；`observeViewport(engine)` 可选。
- 只有用基础组件包（card / item / panel / split / table / date / popover / drawer / toast / skeleton）才需要 `basicKinds` 与 `components-basic`；不用时删掉对应 import、CSS 和 `kinds` 参数。

## 树与布局

`layout` 是子节点数组，顺序按 `order`（没写时 `document()` 会补 10 / 20 / 30…）；`sdk.stack([...])` 可以顺手把一组孩子排成 10 / 20 / 30。

```ts
const root = sdk.app({
  layout: [
    sdk.column({
      slot: { gap: 12, padding: 16 },
      layout: [
        sdk.text({ text: "设置", kind: "title" }),
        sdk.row({ slot: { gap: 8 }, layout: [sdk.button({ text: "保存" }), sdk.button({ text: "取消" })] }),
        sdk.grid({ columns: "repeat(auto-fill, minmax(220px, 1fr))", slot: { gap: 12 }, layout: [] }),
      ],
    }),
  ],
});
```

`slot` 管布局，常用 `gap` / `padding` / `margin` / `size` / `grow` / `shrink` / `flow` / `justify` / `items` / `align` / `gridArea` / `position` / `scroll`；完整字段见 [slot.md](../../../reference/slot.md)。颜色、圆角、阴影写在 `class` 对应的 CSS 里，没有 `style` 字段。

默认没有 `table`、`date`、`popover`、`drawer`、`toast`、`skeleton` 这些 kind；不要写不存在的 kind，用现有容器与内容件组合，或按 [kinds.md](../../../reference/kinds.md) 用 `defineKind` 加业务组件。

## 数据绑定与列表

静态节点用 `bind` 把 settings 字段绑到数据路径；列表用 `collection` 声明 `source`、`key` 和模板：

```ts
let todos = [{ id: "t1", title: "写第一条" }];

const title = sdk.text({ text: "", bind: { text: "profile.name" } });
const list = sdk.list({
  collection: sdk.collection({
    source: "todos",
    key: "id", // 必须存在、是字符串或数字、在本次展开里唯一
    templates: {
      item: sdk.item({ bind: { title: "item.title" } }),
    },
  }),
});
const root = sdk.app({ layout: [title, list] });
const doc = sdk.document(root, { data: { profile: { name: "Ada" }, todos } });
sdk.install(doc);

// 数据变化后只发补丁：数组整体替换，对象合并，null 删除
todos = [{ id: "t2", title: "第二条" }, ...todos];
sdk.data({ todos });
```

几条规则：

- 模板里的绑定路径用 `item.xxx`；普通节点的绑定直接写数据路径，如 `profile.name`。
- 数组形态适合增删排序；条数大、只改少数条目时用 map（以 id 为键的对象）；很大的只读列表用 `window`，见 [data-shape.md](../../../design/data-shape.md) 与 [windowing.md](../../../design/windowing.md)。
- 列表条目按 `key` 复用元素；改一条不要重建整个列表的节点。
- 单个字段也可以 `sdk.patch(nodeId, { "settings.text": "…" })`；`patch` 不能改 `id` / `kind` / `layout` / `order`，结构变化用 `replace` / `insert` / `move` / `remove`。
- 出错会触发 `fault`（未知 settings、key 重复、未知 kind 等）；接上 `sdk.onFault` 先看 `code` 和 `message`。

## 事件与表单

在节点上用 `on` 声明事件对应的 action；在 SDK 上用 `sdk.onEvent` 统一处理：

```ts
const draft = { value: "" };
const name = sdk.input({ placeholder: "姓名", value: "", on: { input: "action.name" } });
const form = sdk.column({ layout: [name] });

sdk.onEvent((event) => {
  if (event.action !== "action.name") return;
  draft.value = event.value ?? "";
  // 受控输入：应用状态变了要 patch 回 settings；值没变时引擎不写 DOM
  sdk.patch(name.id, { "settings.value": draft.value });
});
```

- 事件名用协议表里的：`click` / `input` / `change` / `keydown` / `submit` / `focusin` / `pointerdown` / `scroll` 等；完整列表和载荷字段见 [events.md](../../../reference/events.md)。
- `event` 带 `action`、`nodeId`、`targetId`、`value` 与 `payload`（键盘的 `key` / `ctrlKey`、指针坐标、`checked` 等，随事件类型而变）。
- 要阻止默认行为或停止冒泡：`on: { submit: { action: "action.save", prevent: true, stop: true } }`。
- `checkbox` / `radio` 的勾选值是 `event.payload.checked`；`settings.checked` / `settings.value` 才是控件的显示状态。

## 页面

页面本身也是树里的节点，在 `document()` 的 `pages` 中声明，`active` 指定初始页：

```ts
const home = sdk.column({ layout: [sdk.text({ text: "首页" })] });
const about = sdk.column({ layout: [sdk.text({ text: "关于" })] });
const root = sdk.app({ layout: [home, about] });
const doc = sdk.document(root, {
  pages: [
    { id: home.id, title: "首页", route: "/" },
    { id: about.id, title: "关于", route: "/about" },
  ],
  active: home.id,
});
sdk.install(doc);
sdk.activate(about.id); // 换页；未激活的页面不建 DOM，切回来复用元素与焦点
```

引擎不认识 URL、也不做页面跳转：点击路由、监听 `popstate` 后自己调用 `sdk.activate(pageId)`。页面切换会保存/恢复焦点和声明了 `slot.scroll` 的滚动位置。

## 其它常用更新

| 调用                                                                                             | 作用                                                                    |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| `sdk.data(patch)`                                                                                | 改数据，列表按 `key` 复用                                               |
| `sdk.patch(at, set, unset?)`                                                                     | 改一个节点的 settings / slot / a11y / class / title / hidden / dir / on |
| `sdk.replace(at, node)`                                                                          | 局部树替换，`node.id` 必须等于 `at`                                     |
| `sdk.insert(parent, node, before?)` / `sdk.move(at, parent, order?, before?)` / `sdk.remove(at)` | 结构变化                                                                |
| `sdk.activate(pageId)` / `sdk.focus(at)` / `sdk.scrollTo(at, x, y)`                              | 换页 / 聚焦 / 滚动                                                      |

更新方式的选择与回退规则见 [update-and-fallback.md](../../../design/update-and-fallback.md)。

## 错误、重连与远程

`sdk.onFault((code, message) => …)` 会收到 `settings`、`kind`、`collection`、`tree`、`path`、`protocol`、`event`、`stale`、`page`、`move`、`runtime` 等错误。`sdk.onResync` 在版本对不上时触发；跨进程请使用 `attachEngine` / `attachSdk`（`reinstall: () => sdk.install(doc)`）或 `reconnect`，细节和消息形状见 [protocol.md](../../../reference/protocol.md)。

## TypeScript 补充

- 同样的调用在 TS 里会用 `kinds.json` 生成的类型检查 settings；写错字段 `tsc` 就会报错。`sdk.button({ text: "保存" })` 这类方法来自生成代码，和 `sdk.node("button", …)` 等价。
- 需要类型时：`import type { SdkNode } from "@hanyang06/sdk"`、`import type { TreeDocument } from "@hanyang06/protocol"`。
- TS 模板的 `npm run build` 会先跑 `tsc --noEmit` 再 Vite 构建；JS 模板只跑 Vite。
- JS 与 TS 运行的是同一个 `@hanyang06/sdk`；不需要为 JS 找另一套库。

## 完成前自查

- [ ] 引入了 `@hanyang06/engine/styles.css`；用了基础组件时也注册了 `kinds: basicKinds`。
- [ ] 调用了 `bindEvents(container, engine, host)` 与 `observeResize(container, engine)`。
- [ ] 第一棵树用 `sdk.install(sdk.document(root, { data? }))`；后续用 `data` / `patch`，没有反复 install。
- [ ] 接上了 `sdk.onFault`；事件 action 对得上。
- [ ] 没有 `innerHTML`、HTML 字符串或对 DOM 的直接操作（宿主与 SSR 适配器除外；SSR 只序列化 Engine 已渲染的结构）。
- [ ] 未知 kind / 字段没有凭感觉写；用到的字段在 [SKILL.md](../SKILL.md) 的 kind 表或契约里。
