"""NLFramework 的 Python SDK（协议客户端）。

只做三件事：造节点、组装文档、发消息 / 收消息。
协议类型与 JS 侧共享 @nlframework/protocol；这里是最小 Python 镜像。
"""

from __future__ import annotations

import math
import secrets
from collections.abc import Callable
from typing import Any

from ._builders import BUILDER_NAMES as BUILDER_NAMES
from ._builders import SdkBuildersMixin

__version__ = "0.0.1"

_NODE_KEYS = {
    "order",
    "layout",
    "bind",
    "on",
    "slot",
    "collection",
    "a11y",
    "class",
    "title",
    "hidden",
    "dir",
}


class Sdk(SdkBuildersMixin):
    def __init__(self, new_id: Callable[[], str] | None = None) -> None:
        self._new_id = new_id or (lambda: secrets.token_hex(8))
        self.version = 0
        self._event_handlers: list[Callable[[dict], None]] = []
        self._fault_handlers: list[Callable[[str, str], None]] = []
        self._resync_handlers: list[Callable[[int], None]] = []
        self._geometry_handlers: list[Callable[[dict], None]] = []

    def _msg(self, msg: dict) -> dict:
        msg["base"] = self.version
        return msg

    def node(self, _kind: str, /, **init: Any) -> dict:
        """造一个节点。settings 的字段平铺着写：node("button", text="保存")

        _kind 是「位置参数专用」——因为某些 kind 自己有一个叫 kind 的 settings 字段。
        """
        node: dict[str, Any] = {"id": self._new_id(), "kind": _kind}
        order = init.pop("order", None)
        if order is not None:
            node["order"] = order
        settings: dict[str, Any] = dict(init.pop("settings", {}) or {})
        for key, value in list(init.items()):
            if key in _NODE_KEYS:
                node[key] = value
                init.pop(key)
            else:
                settings[key] = value
        if settings:
            node["settings"] = settings
        return node

    def stack(self, children: list[dict]) -> list[dict]:
        """把孩子的 order 排成 10、20、30……；返回新列表，不改原节点。"""
        return [{**child, "order": (i + 1) * 10} for i, child in enumerate(children)]

    def collection(
        self,
        *,
        source: str,
        key: str,
        templates: dict[str, dict],
        select: str | None = None,
        window: dict | None = None,
    ) -> dict:
        out: dict[str, Any] = {"source": source, "key": key, "templates": templates}
        if select:
            out["select"] = select
        if window:
            out["window"] = window
        return out

    def document(
        self,
        root: dict,
        *,
        pages: list[dict] | None = None,
        active: str = "",
        data: dict | None = None,
    ) -> dict:
        return {
            "schema": "nlframework.tree/1",
            "version": 1,
            "root": self._with_order(root, 0),
            "pages": pages or [],
            "active": active,
            "data": data or {},
        }

    def _with_order(self, node: dict, index: int) -> dict:
        """和 TS 的 document() 一样：没写 order 就按 layout 位置补 10 / 20 / 30…"""
        out = dict(node)
        if "order" not in out:
            out["order"] = (index + 1) * 10
        layout = node.get("layout")
        if layout:
            out["layout"] = [self._with_order(child, i) for i, child in enumerate(layout)]
        collection = node.get("collection")
        if collection:
            templates = collection.get("templates") or {}
            out["collection"] = {
                **collection,
                "templates": {name: self._with_order(tpl, 0) for name, tpl in templates.items()},
            }
        return out

    def window_slice(
        self,
        items: list,
        *,
        offset: float,
        viewport: float,
        item_height: float,
        overscan: int = 3,
    ) -> dict:
        """和 TypeScript 版逐字一致的切片规则。"""
        total = len(items)
        count = math.ceil(viewport / item_height) + overscan * 2
        start = max(0, min(int(offset // item_height) - overscan, total - count))
        end = min(total, start + count)
        return {"total": total, "offset": start, "items": items[start:end]}

    # ---- 消息（直接发出去就行） ----
    def install(self, doc: dict) -> dict:
        return self._msg({"t": "install", "doc": doc})

    def replace(self, at: str, node: dict) -> dict:
        return self._msg({"t": "replace", "at": at, "node": node})

    def insert(self, parent: str, node: dict, before: str | None = None) -> dict:
        msg: dict[str, Any] = {"t": "insert", "parent": parent, "node": node}
        if before is not None:
            msg["before"] = before
        return self._msg(msg)

    def patch(self, at: str, set_: dict, unset: list[str] | None = None) -> dict:
        return self._msg({"t": "patch", "at": at, "set": set_, "unset": unset or []})

    def remove(self, at: str) -> dict:
        return self._msg({"t": "remove", "at": at})

    def move(
        self,
        at: str,
        parent: str,
        order: int | None = None,
        before: str | None = None,
    ) -> dict:
        msg: dict[str, Any] = {"t": "move", "at": at, "parent": parent}
        if order is not None:
            msg["order"] = order
        if before is not None:
            msg["before"] = before
        return self._msg(msg)

    def data(self, patch: dict) -> dict:
        return self._msg({"t": "data", "patch": patch})

    def activate(self, page: str) -> dict:
        return self._msg({"t": "activate", "page": page})

    def focus(self, at: str) -> dict:
        return self._msg({"t": "focus", "at": at})

    def scroll_to(self, at: str, x: float, y: float) -> dict:
        return self._msg({"t": "scrollTo", "at": at, "x": x, "y": y})

    # ---- 收消息 ----
    def receive(self, msg: dict) -> None:
        kind = msg.get("t")
        if kind == "version":
            self.version = int(msg["v"])
        elif kind == "event":
            for handler in self._event_handlers:
                handler(msg)
        elif kind == "fault":
            for handler in self._fault_handlers:
                handler(str(msg.get("code", "")), str(msg.get("message", "")))
        elif kind == "resync":
            for handler in self._resync_handlers:
                handler(int(msg["expect"]))
        elif kind == "geometry":
            for handler in self._geometry_handlers:
                handler(msg)

    def on_event(self, handler: Callable[[dict], None]) -> None:
        self._event_handlers.append(handler)

    def on_fault(self, handler: Callable[[str, str], None]) -> None:
        self._fault_handlers.append(handler)

    def on_resync(self, handler: Callable[[int], None]) -> None:
        self._resync_handlers.append(handler)

    def on_geometry(self, handler: Callable[[dict], None]) -> None:
        self._geometry_handlers.append(handler)
