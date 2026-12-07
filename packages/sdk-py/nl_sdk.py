"""NLEngine 的 Python SDK（最小可用）。

只做三件事：造节点、组装文档、算窗口。
协议全是 JSON——没有函数、没有回调，所以换个语言写 sdk 只要照形状发消息。
"""

from __future__ import annotations

import math
import secrets
from typing import Any, Callable

# 节点自己的字段；其余的都算 settings
_NODE_KEYS = {
    "order",
    "layout",
    "bind",
    "on",
    "emit",
    "slot",
    "collection",
    "a11y",
    "class",
    "title",
    "source",
}


class Sdk:
    def __init__(self, new_id: Callable[[], str] | None = None) -> None:
        # 16 位小写十六进制，出生即定
        self._new_id = new_id or (lambda: secrets.token_hex(8))

    def node(self, _kind: str, /, **init: Any) -> dict:
        """造一个节点。settings 的字段平铺着写：node("button", text="保存")

        _kind 是「位置参数专用」——因为某些 kind 自己有一个叫 kind 的 settings 字段，
        比如 text 的 kind="title" 表示标题样式。
        """
        node: dict[str, Any] = {"id": self._new_id(), "kind": _kind, "order": init.pop("order", 0)}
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
            "schema": "nlengine.tree/1",
            "version": 1,
            "root": root,
            "pages": pages or [],
            "active": active,
            "data": data or {},
        }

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
        return {"t": "install", "doc": doc}

    def replace(self, at: str, node: dict) -> dict:
        return {"t": "replace", "at": at, "node": node}

    def patch(self, at: str, set_: dict, unset: list[str] | None = None) -> dict:
        return {"t": "patch", "at": at, "set": set_, "unset": unset or []}

    def remove(self, at: str) -> dict:
        return {"t": "remove", "at": at}

    def move(self, at: str, parent: str, order: int | None = None) -> dict:
        msg: dict[str, Any] = {"t": "move", "at": at, "parent": parent}
        if order is not None:
            msg["order"] = order
        return msg

    def data(self, patch: dict) -> dict:
        return {"t": "data", "patch": patch}

    def activate(self, page: str) -> dict:
        return {"t": "activate", "page": page}
