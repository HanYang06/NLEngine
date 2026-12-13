"""用 Python 造出一棵树，打印成 JSON。

跑法：python packages/sdk-py/example.py
输出可以直接喂给引擎的 install 消息。
"""

import json
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "src"))

from nl_sdk import Sdk  # noqa: E402


def build(sdk: Sdk) -> dict:
    card = sdk.node("item", order=0, bind={"title": "item.title", "meta": "item.meta"})
    feed = sdk.node(
        "list",
        order=30,
        collection=sdk.collection(source="ideas.feed", key="id", templates={"item": card}),
    )
    title = sdk.node("text", order=10, text="这棵树是 Python 造的", kind="title")
    hint = sdk.node("text", order=20, text="引擎只拿到了一段 JSON。", kind="muted")
    root = sdk.node("app", order=0, layout=[sdk.node("column", order=10, layout=[title, hint, feed])])
    return sdk.document(
        root,
        data={
            "ideas": {
                "feed": [
                    {"id": "a", "title": "来自 Python 的第一条", "meta": "py"},
                    {"id": "b", "title": "来自 Python 的第二条", "meta": "py"},
                ]
            }
        },
    )


if __name__ == "__main__":
    sdk = Sdk()
    doc = build(sdk)
    # window_slice 的对照值，给 verify 脚本比对两边规则是否一致
    demo = list(range(100))
    window = sdk.window_slice(demo, offset=400, viewport=200, item_height=20, overscan=0)
    messages = {
        "insert": sdk.insert("parent", sdk.node("text", text="x"), before="sibling"),
        "move": sdk.move("a", "b", before="c"),
    }
    events = []
    sdk.on_event(events.append)
    sdk.receive({"t": "version", "v": 7})
    sdk.receive({"t": "event", "nodeId": "n1", "action": "action.x", "value": "v"})
    print(
        json.dumps(
            {
                "doc": doc,
                "window": {"offset": window["offset"], "count": len(window["items"])},
                "messages": messages,
                "version": sdk.version,
                "events": events,
            }
        )
    )
