# SDK：给「人」用的那一半

## 一句话

引擎是给机器吃的，SDK 是给人用的。
SDK 只做四件事：摆节点、复用、声明绑定、把消息发出去。**它不求值**。

## 用起来长这样

```ts
import { Engine, DomHost, bindEvents } from "@nlframework/engine";
import { Sdk } from "@nlframework/sdk";

const host = new DomHost();
const engine = new Engine({ host, container });
const sdk = new Sdk();

// 通道：同进程直连。换成 WebSocket 就是远程
sdk.connect((m) => engine.receive(m));
engine.onOutbound((m) => sdk.receive(m));

const title = sdk.node("text", { text: "最近的想法", kind: "title" });
const list = sdk.node("list", {
  collection: sdk.collection({ source: "ideas.feed", key: "id", templates: { item: card } }),
});
const page = sdk.node("column", { class: "grow", layout: [title, list] });

sdk.install(
  sdk.document(root, { pages: [{ id: page.id, title: "首页", route: "/" }], active: page.id, data }),
);
bindEvents(container, engine, host);

sdk.onEvent((e) => {
  if (e.action === "action.add") sdk.data({ ideas: { feed: next } });
});
```

**要写的东西只有这些。** 没有 id、没有 chain——那些是 SDK 的事；`order` 也可以省，`document()` 会按 layout 位置补 `10 / 20 / 30…`（P1-01 完成）。

## 两种写法，一样的东西

每个 kind 都有自己的方法，参数和 settings 都带类型（由 `kinds.json` 生成）：

```ts
sdk.button({ text: "保存", variant: "primary", on: { click: "action.save" } });
sdk.text({ text: "标题", kind: "title" });
```

也可以用泛型写法，适合运行时才知道 kind 的场合：

```ts
sdk.node("button", { text: "保存" });
sdk.node(someKind, settings);
```

两种写法最终都是同一个 `node()`，没有任何区别——**写错的字段当场报错**，不用等到跑起来。

## 一条不能越过的线：SDK 只声明，不求值

| 谁做 | 做什么                                           |
| ---- | ------------------------------------------------ |
| SDK  | 结构长什么样、这里绑哪条数据、这个列表用哪个模板 |
| 引擎 | 把数据填进去、把列表展开成节点、发 id、更新 DOM  |

如果 SDK 自己把数据填好再发过来，每次数据变化都得重建整棵树——引擎按数据展开的优势就没了。

## 消息协议

两个方向，两种消息：

```ts
// 外面 → 引擎
type Up =
  | { t: "install"; doc } // 整棵树
  | { t: "insert"; parent; node; before? } // 在父节点下插入
  | { t: "replace"; at; node } // 局部树 / 单节点
  | { t: "move"; at; parent; order?; before? } // 换父亲
  | { t: "patch"; at; set; unset } // 改节点自己
  | { t: "remove"; at }
  | { t: "data"; patch } // 只发数据
  | { t: "activate"; page }; // 换页
// 每种都可以带 base：「我以为你停在第几版」

// 引擎 → 外面
type Down =
  | { t: "version"; v } // 应用完一条，版本 +1
  | { t: "event"; nodeId; type; action; value; prevent? } // 用户点了/输入了
  | { t: "fault"; code; message } // 树不合法、kind 不认识、settings 越界……
  | { t: "resync"; expect }; // 版本对不上，按 expect 重发
```

**版本对不上就不应用。** 这是回退阶梯的第一级：消息互相打架时，宁可让外面重发，也不要把树改坏。

## 一次点击走完一圈

1. 用户点按钮
2. 引擎发出 `{ t: "event", nodeId, action: "action.add" }`
3. SDK 按 action 找到处理函数
4. 处理函数改数据
5. SDK 发 `{ t: "data", patch }`
6. 引擎只重建受影响的节点

整圈只有**一次数据往返**，没有树往返。

## 边界

- SDK **不认识 DOM**
- SDK **不碰样式**
- 低层 Sdk **不持有一份自己的树**：它是"造一次树 → 之后只发数据"
- 高层 `Handle` / `Ui` / `App` / `Router` 会持有一棵可变树，属于**实验层**，行为与已知问题见 [api.md](api.md) 的「高层应用层（实验）」
