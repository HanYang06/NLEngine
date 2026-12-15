# Python 篇

Python 端只做三件事：造节点、组装树文档、生成和接收 JSON 消息。它不渲染 DOM、不处理布局，也不持有浏览器里的界面状态；浏览器端仍然要有 `@hanyang06/engine`。先读 [SKILL.md](../SKILL.md) 的共同心智与 kind 表；树的形状与 JS/TS 篇章一致。

## 安装状态（先看）

- 当前包名 `nl-sdk`、版本 `0.0.1`、MIT，**还没有发布到 PyPI**；不要把 `pip install nl-sdk` 当可用命令。本地可 `cd packages/sdk-py && uv build && python -m pip install dist/nl_sdk-0.0.1-py3-none-any.whl`。
- 在 NLFramework 仓库里用 `packages/sdk-py`：

```bash
python -m pip install -e packages/sdk-py
# 或者不安装，把源码目录交给 PYTHONPATH
PYTHONPATH=packages/sdk-py/src python your_server.py
# 或者：cd packages/sdk-py && uv sync
```

- import 路径是 `from nl_sdk import Sdk`；源码在 `packages/sdk-py/src/nl_sdk/__init__.py`。不在仓库里时，把 `nl_sdk` 目录放到 Python 能 import 到的位置。

## 它怎么工作

- `sdk.node(...)` 返回普通 dict；`sdk.document(...)` 返回完整 TreeDocument（`schema: "nlframework.tree/1"`）。
- Python SDK **没有** `connect` / `send`。`sdk.install(doc)`、`sdk.data(patch)`、`sdk.patch(...)` 都只返回消息 dict；用你自己的 WebSocket / 队列把 `json.dumps(msg)` 发到浏览器引擎。
- 引擎发回来的每条 JSON，解出来交给 `sdk.receive(msg)`：`version` 会更新 `sdk.version`， `event` / `fault` / `resync` / `geometry` 会分发给对应回调。**所有入站消息都要喂给它**，不要只喂事件。
- Python 不要求浏览器端再装 JS 的 `Sdk`；浏览器只需要 `@hanyang06/engine` 接 WebSocket。

## 最小可运行例子

下面是 Python 服务端的核心代码；`send` 换成你的通道即可（例如 `await ws.send(json.dumps(msg))`）。

```python
import json
from nl_sdk import Sdk

sdk = Sdk()
clicked = 0

label = sdk.node("text", kind="muted", text="点击 0 次")
button = sdk.node("button", text="点我", on={"click": "action.add"})
root = sdk.node("app", order=0, layout=[
    sdk.node("column", order=10, slot={"gap": 12}, layout=[button, label]),
])
doc = sdk.document(root)

def send(msg: dict) -> None:
    ...  # 你的传输：json.dumps(msg) 后发给浏览器

def on_event(event: dict) -> None:
    global clicked
    if event.get("action") != "action.add":
        return
    clicked += 1
    send(sdk.patch(label["id"], {"settings.text": f"点击 {clicked} 次"}))

sdk.on_event(on_event)
sdk.on_fault(lambda code, message: print("[NLFramework]", code, message))
send(sdk.install(doc))

def on_message(raw: str) -> None:
    sdk.receive(json.loads(raw))  # 必须先喂 version，再发下一条消息
```

## 列表、绑定与更新

```python
todos = [{"id": "t1", "title": "写第一条"}]
feed = sdk.node("list", collection=sdk.collection(
    source="todos",
    key="id",
    templates={"item": sdk.node("text", text="", bind={"text": "item.title"})},
))
root = sdk.node("app", order=0, layout=[feed])
doc = sdk.document(root, data={"todos": todos})
send(sdk.install(doc))

# 数据变了，发 data 补丁；数组整体替换，对象合并，null 删除
todos.insert(0, {"id": "t2", "title": "新的"})
send(sdk.data({"todos": todos}))
```

- 绑定路径在列表模板里写 `item.title`，普通节点直接写 `profile.name`。
- 单字段更新用 `sdk.patch(node_id, {"settings.text": "…"})`；改 `value` / `checked` 用 `settings.value` / `settings.checked`。
- `class` 是 Python 关键字，需要这么传：`sdk.node("text", **{"class": "title"}, text="Hi")`；`hidden`、`dir` 等节点字段照常传。

## 版本、resync 与视口（0.0.1 的坑）

- **一次只发一条未回执的消息。** Python SDK 没有 TS 版那样的在途计数：每个 builder 返回的 dict 都带 `base = sdk.version`。把引擎回的 `{"t": "version", "v": N}` 喂给 `sdk.receive` 之后，`sdk.version` 才更新；否则下一条消息的 base 是旧的，引擎会回 `fault` + `resync`。事件触发的一条更新（一次 `sdk.data` 或一次 `sdk.patch`）是安全的；要连发多条，就等每条 `version` 回执后按队列发。
- **`resync` 要自己对齐版本并重发树。** 0.0.1 的 `sdk.receive` 收到 `resync` 只调用 `on_resync(expect)`，不会自动改 `sdk.version`：

```python
def on_resync(expect: int) -> None:
    sdk.version = expect
    send(sdk.install(doc))

sdk.on_resync(on_resync)
```

- **`viewport` 要自己看。** 0.0.1 的 `receive` 不认识 `viewport` 消息；需要按视口换树时，在原始消息循环里判断 `msg.get("t") == "viewport"`。Python SDK 没有 `on_viewport` / `breakpointOf`。

## API 一览（0.0.1）

```text
sdk.<kind>(**fields)                         # BUILDER_NAMES 名单里的每个 kind：app/button/…/textarea
sdk.node(kind, /, **fields)                 # kind 只能按位置传；settings 字段平铺
sdk.stack(children)                         # 返回 order 为 10、20、30… 的新列表，不改原节点
sdk.collection(source=, key=, templates=, select=?, window=?)
sdk.document(root, pages=?, active="", data=?)
sdk.window_slice(items, offset=, viewport=, item_height=, overscan=3)
sdk.install(doc); sdk.replace(at, node); sdk.insert(parent, node, before=None)
sdk.patch(at, {"settings.text": "…"}); sdk.remove(at); sdk.move(at, parent, order=None, before=None)
sdk.data(patch); sdk.activate(page); sdk.focus(at); sdk.scroll_to(at, x, y)
sdk.receive(msg); sdk.on_event(fn); sdk.on_fault(fn); sdk.on_resync(fn); sdk.on_geometry(fn)
```

每个 core + basic kind 都有同名构建器（`sdk.text(...)` 等，`BUILDER_NAMES` 是完整名单）；`sdk.stack(children)` 返回按 10、20… 排好 `order` 的新列表。`node(kind, ...)` 的 `kind` 是位置参数专用（因为 `text` 这个 kind 有一个 settings 字段也叫 `kind`）。Python 没有 `Handle` / `Ui` / `App` / `Router`；`window` 的配置仍用树字段 `window={"itemHeight": 40}`，而 `window_slice` 的参数是 `item_height=40`。

## 浏览器端最小接线（JS，只需一次）

```js
import "@hanyang06/engine/styles.css";
import { bindEvents, DomHost, Engine, observeResize } from "@hanyang06/engine";

const container = document.getElementById("app");
if (!container) throw new Error('index.html 缺少 <div id="app"></div>');
const host = new DomHost();
const engine = new Engine({ host, container });
const ws = new WebSocket("ws://127.0.0.1:8787/ws");
ws.onmessage = (e) => engine.receive(JSON.parse(e.data));
engine.onOutbound((m) => ws.send(JSON.stringify(m)));
bindEvents(container, engine, host);
observeResize(container, engine);
```

如果树里用了基础组件（card / item / panel / split / table / date / popover / drawer / toast / skeleton），在这段之前安装 `@hanyang06/components-basic`，引入 `basicKinds` 并把它作为 `kinds` 传给 `Engine`，同时引它的 CSS；其余与 JS/TS 篇章相同。

## 目前不支持 / 不要假设

- 不能在 Python 里直接渲染 DOM 或计算布局；不要把 Python SDK 当作 UI 框架使用。
- 没有 `on_viewport` / `breakpointOf`，也没有 `Handle` 等 TypeScript 高层；这版只做协议客户端。
- Python SDK 不在客户端校验 settings：字段拼错会一路进 settings，最后由浏览器端 Engine 报 `fault`。所以必须接上 `sdk.on_fault`。
- `sdk.window_slice` 的 `items` 是完整数组，只返回 `{total, offset, items}`；数据更新仍然走 `sdk.data`。

## 更多

- [SKILL.md](../SKILL.md) 的共同树结构、kind 表、常见坑
- [JavaScript / TypeScript 篇](javascript-typescript.md) 的完整浏览器接线
- [SDK API](../../../reference/sdk-api.md)、[协议与错误码](../../../reference/protocol.md)
- [远程驱动设计](../../../design/remote.md)
