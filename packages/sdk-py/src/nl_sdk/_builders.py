# 本文件由 tools/gen-kinds.mjs 从 schema/tree/kinds.json 生成，不要手改。

from typing import Any

BUILDER_NAMES: tuple[str, ...] = (
    "app",
    "button",
    "card",
    "checkbox",
    "column",
    "date",
    "drawer",
    "grid",
    "image",
    "input",
    "item",
    "link",
    "list",
    "modal",
    "panel",
    "popover",
    "radio",
    "row",
    "select",
    "skeleton",
    "spinner",
    "split",
    "tab",
    "table",
    "tabs",
    "text",
    "textarea",
    "toast",
)

# 每种 kind 一个方法（含基础组件包）；Sdk 继承它并实现 node()。
class SdkBuildersMixin:
    def node(self, _kind: str, /, **init: Any) -> dict[str, Any]:
        raise NotImplementedError

    def app(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `app` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("app", **init)

    def button(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `button` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("button", **init)

    def card(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `card` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("card", **init)

    def checkbox(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `checkbox` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("checkbox", **init)

    def column(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `column` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("column", **init)

    def date(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `date` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("date", **init)

    def drawer(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `drawer` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("drawer", **init)

    def grid(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `grid` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("grid", **init)

    def image(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `image` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("image", **init)

    def input(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `input` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("input", **init)

    def item(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `item` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("item", **init)

    def link(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `link` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("link", **init)

    def list(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `list` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("list", **init)

    def modal(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `modal` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("modal", **init)

    def panel(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `panel` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("panel", **init)

    def popover(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `popover` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("popover", **init)

    def radio(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `radio` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("radio", **init)

    def row(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `row` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("row", **init)

    def select(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `select` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("select", **init)

    def skeleton(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `skeleton` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("skeleton", **init)

    def spinner(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `spinner` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("spinner", **init)

    def split(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `split` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("split", **init)

    def tab(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `tab` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("tab", **init)

    def table(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `table` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("table", **init)

    def tabs(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `tabs` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("tabs", **init)

    def text(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `text` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("text", **init)

    def textarea(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `textarea` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("textarea", **init)

    def toast(self, /, **init: Any) -> dict[str, Any]:
        """造一个 `toast` 节点；settings 字段平铺在关键字参数里。"""
        return self.node("toast", **init)

