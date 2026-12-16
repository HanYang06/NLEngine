# nl-sdk（Python）

NLFramework 的 Python 协议客户端：造节点、组装文档、发消息、收引擎消息。
和 `packages/sdk-ts` 共用同一份协议形状（`packages/protocol`），**不求值、不碰 DOM**。

## 安装

当前版本 `0.0.1`，许可证 MIT。**尚未发布到 PyPI**，所以不要依赖 `pip install nl-sdk`；从仓库构建或本地安装：

```bash
cd packages/sdk-py
uv build                         # dist/nl_sdk-0.0.1-py3-none-any.whl 与 sdist
python -m pip install dist/nl_sdk-0.0.1-py3-none-any.whl
# 或从源码安装 / 开发：
python -m pip install -e .
# 或用 uv 建环境：
uv sync
# 或不安装，直接把它交给 PYTHONPATH：
PYTHONPATH=packages/sdk-py/src python -c "import nl_sdk; print(nl_sdk.__version__)"
```

要求 Python ≥ 3.10。运行时只用标准库（`math` / `secrets` / `typing`），没有第三方依赖；包内带 `py.typed`。

## 用

每个 kind 有同名构建器（`sdk.app(...)`、`sdk.button(...)`、`sdk.card(...)` …，全部名单见 `BUILDER_NAMES`）；`sdk.node(kind, ...)` 仍可用。`sdk.stack(children)` 按 10、20、30… 给子节点排 `order`，返回新列表，不改原节点。

```python
from nl_sdk import Sdk

sdk = Sdk()
card = sdk.item(bind={"title": "item.title", "meta": "item.meta"})
feed = sdk.list(collection=sdk.collection(
    source="ideas.feed", key="id", templates={"item": card},
))
root = sdk.app(order=0, layout=[
    sdk.column(layout=sdk.stack([
        sdk.text(text="想法", kind="title"),
        feed,
    ])),
])
doc = sdk.document(root, data={"ideas": {"feed": []}})
```

`text` 等 kind 的 `kind` settings 字段照常通过关键字传入（`sdk.text(kind="title", text="...")`）；`node()` 的 kind 仍是位置参数专用。

发消息（每条自动带 `base`）：`install` / `replace` / `insert` / `patch` / `remove` / `move` / `data` / `activate` / `focus` / `scroll_to`。
收消息：`receive(msg)` 之后用 `on_event` / `on_fault` / `on_resync` / `on_geometry` 注册回调。事件 dict 与 TS 的 `EventMessage` 同形；从集合实例冒出的 `event` 额外带 `collectionId`（集合节点 id）与 `itemKey`（稳定条目 key）。

示例见 `example.py`：

```bash
python example.py   # 打印一棵可 install 的树和对照数据
```

## 结构

```
pyproject.toml                  uv_build；requires-python >= 3.10；零运行时依赖
src/nl_sdk/__init__.py          Sdk、__version__、stack 与消息收发
src/nl_sdk/_builders.py         由 npm run gen 从 kinds.json 生成的 per-kind 构建器
src/nl_sdk/py.typed             内联类型标记
LICENSE                         MIT
example.py                      造树 / 窗口切片 / 消息对照值
```

## 验收

```bash
npm run test:py    # stdlib unittest：构建器、stack、消息、窗口切片
npm run verify:py  # 跨语言验证；并 uv build，在临时干净 venv 安装 wheel 检查元数据与构建器
```

`verify:py` 需要 `uv`。CI 的 e2e job 会先安装 uv，再跑包含 `verify:py` 的 `npm run verify:all`；check job 跑 `npm run test:py`。

## 已知边界

- 不看视口 / 断点：没有 `on_viewport` 或 `breakpointOf`；视口由浏览器引擎或调用方自己处理。
- 不校验 settings 契约：未知字段会原样进 settings，由浏览器端 Engine 报 `fault`。
- `Handle` / `Ui` / `App` / `Router` 仍是 TypeScript 的实验高层，不在 Python SDK 里。
