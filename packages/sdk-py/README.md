# nl-sdk（Python）

NLFramework 的 Python 协议客户端：造节点、组装文档、发消息、收引擎消息。
和 `packages/sdk-ts` 共用同一份协议形状（`packages/protocol`），**不求值、不碰 DOM**。

## 装

当前 `0.0.1`，仓库内部包，还没发布到 PyPI；下面是发布后也成立的用法。三种用法任选：

```bash
cd packages/sdk-py
uv sync                 # 用 uv（会按 pyproject.toml 建环境）
# 或者
python -m pip install -e .
# 或者不装，直接把源码目录放进 PYTHONPATH
PYTHONPATH=packages/sdk-py/src python -c "import nl_sdk; print(nl_sdk.__version__)"
```

运行时只依赖标准库（`math` / `secrets` / `typing`），没有第三方依赖。

## 用

```python
from nl_sdk import Sdk

sdk = Sdk()
card = sdk.node("item", bind={"title": "item.title", "meta": "item.meta"})
feed = sdk.node("list", collection=sdk.collection(
    source="ideas.feed", key="id", templates={"item": card},
))
root = sdk.node("app", order=0, layout=[feed])
doc = sdk.document(root, data={"ideas": {"feed": []}})
```

发消息（每条自动带 `base`）：`install` / `replace` / `insert` / `patch` / `remove` / `move` / `data` / `activate`。
收消息：`receive(msg)` 之后用 `on_event` / `on_fault` / `on_resync` / `on_geometry` 注册回调。事件 dict 与 TS 的 `EventMessage` 同形；从集合实例冒出的 `event` 额外带 `collectionId`（集合节点 id）与 `itemKey`（稳定条目 key）。

示例见 `example.py`：

```bash
python example.py   # 打印一棵可 install 的树和对照数据
```

## 结构

```
pyproject.toml            uv_build；requires-python >= 3.10
src/nl_sdk/__init__.py    实现（Sdk 与 __version__）
example.py                造树 / 窗口切片 / 消息对照值
```

## 验收

仓库根目录跑 `npm run verify:py`：Python 造树 → JS 引擎渲染、窗口切片两边一致、消息带 base。
CI 用 Python 3.12（见 `.github/workflows/ci.yml`），`requires-python` 保持 >= 3.10。

## 已知缺口

- 没有 `stack` 与 per-kind 构建器（`sdk.node("button", text=...)` 仍可用，只是没有逐个方法）。
- 没有视口/断点镜像：Python 侧通常只负责发树，视口由浏览器引擎回传给会接收的 JS 端。
