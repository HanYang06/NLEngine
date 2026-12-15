import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "src"))

from nl_sdk import BUILDER_NAMES, Sdk


class SdkNodeTest(unittest.TestCase):
    def setUp(self):
        self.sdk = Sdk(new_id=lambda: "0000000000000001")

    def test_settings_are_flattened(self):
        node = self.sdk.node("button", text="保存", order=20)
        self.assertEqual(node["settings"], {"text": "保存"})
        self.assertEqual(node["order"], 20)

    def test_node_does_not_guess_order(self):
        node = self.sdk.node("text", text="x")
        self.assertNotIn("order", node)

    def test_node_scope_fields_are_not_settings(self):
        node = self.sdk.node(
            "app",
            layout=[],
            bind={"text": "a.b"},
            on={"click": "action.x"},
            slot={"gap": 4},
            a11y={"label": "x"},
            title="root",
            hidden=True,
            dir="rtl",
            **{"class": "nl-app"},
        )
        self.assertEqual(node["layout"], [])
        self.assertEqual(node["bind"], {"text": "a.b"})
        self.assertEqual(node["title"], "root")
        self.assertTrue(node["hidden"])
        self.assertEqual(node["dir"], "rtl")
        self.assertNotIn("settings", node)

    def test_kind_can_be_a_settings_field(self):
        node = self.sdk.node("text", kind="title")
        self.assertEqual(node["settings"], {"kind": "title"})

    def test_stack_orders_children_without_mutating(self):
        first = self.sdk.text(text="a")
        second = self.sdk.button(text="b", order=99)
        stacked = self.sdk.stack([first, second])
        self.assertEqual([node["order"] for node in stacked], [10, 20])
        self.assertNotIn("order", first)
        self.assertEqual(second["order"], 99)
        self.assertEqual(stacked[0]["settings"], {"text": "a"})
        self.assertIsNot(stacked[0], first)

    def test_per_kind_builders_cover_every_contract_kind(self):
        self.assertIn("app", BUILDER_NAMES)
        self.assertIn("card", BUILDER_NAMES)
        for kind in BUILDER_NAMES:
            node = getattr(self.sdk, kind)()
            self.assertEqual(node["kind"], kind)
            self.assertTrue(node["id"])
        node = self.sdk.text(kind="title", text="你好", order=20)
        self.assertEqual(node["settings"], {"kind": "title", "text": "你好"})
        self.assertEqual(node["order"], 20)
        button = self.sdk.button(text="保存", on={"click": "action.save"}, hidden=True, dir="rtl")
        self.assertEqual(button["settings"], {"text": "保存"})
        self.assertEqual(button["on"], {"click": "action.save"})
        self.assertTrue(button["hidden"])
        self.assertEqual(button["dir"], "rtl")


class DocumentTest(unittest.TestCase):
    def setUp(self):
        self.sdk = Sdk()

    def test_document_fills_order_like_typescript(self):
        leaf = self.sdk.node("text", text="x")
        column = self.sdk.node("column", layout=[leaf])
        root = self.sdk.node("app", layout=[column])
        doc = self.sdk.document(root)
        self.assertEqual(doc["root"]["order"], 10)
        self.assertEqual(doc["root"]["layout"][0]["order"], 10)
        self.assertEqual(doc["root"]["layout"][0]["layout"][0]["order"], 10)

    def test_explicit_order_survives(self):
        leaf = self.sdk.node("text", text="x", order=40)
        root = self.sdk.node("app", layout=[leaf], order=0)
        doc = self.sdk.document(root)
        self.assertEqual(doc["root"]["order"], 0)
        self.assertEqual(doc["root"]["layout"][0]["order"], 40)

    def test_collection_template_order_is_filled(self):
        template = self.sdk.node("item", bind={"title": "item.title"})
        list_node = self.sdk.node(
            "list",
            collection=self.sdk.collection(source="feed", key="id", templates={"item": template}),
        )
        doc = self.sdk.document(self.sdk.node("app", layout=[list_node]))
        tpl = doc["root"]["layout"][0]["collection"]["templates"]["item"]
        self.assertEqual(tpl["order"], 10)

    def test_collection_omits_unset_options(self):
        coll = self.sdk.collection(source="s", key="id", templates={})
        self.assertNotIn("select", coll)
        self.assertNotIn("window", coll)
        coll = self.sdk.collection(source="s", key="id", templates={}, select="t", window={"itemHeight": 20})
        self.assertEqual(coll["select"], "t")
        self.assertEqual(coll["window"], {"itemHeight": 20})


class WindowSliceTest(unittest.TestCase):
    def setUp(self):
        self.sdk = Sdk()

    def test_middle_window(self):
        items = list(range(100))
        window = self.sdk.window_slice(items, offset=400, viewport=200, item_height=20, overscan=0)
        self.assertEqual((window["total"], window["offset"], len(window["items"])), (100, 20, 10))

    def test_top_window_is_clamped(self):
        items = list(range(100))
        window = self.sdk.window_slice(items, offset=0, viewport=200, item_height=20)
        self.assertEqual(window["offset"], 0)
        self.assertEqual(len(window["items"]), 16)

    def test_bottom_window_is_clamped(self):
        items = list(range(100))
        window = self.sdk.window_slice(items, offset=1000, viewport=200, item_height=20)
        self.assertEqual(window["offset"], 47)
        self.assertEqual(len(window["items"]), 16)


class MessageTest(unittest.TestCase):
    def setUp(self):
        self.sdk = Sdk()

    def test_base_is_current_version(self):
        self.assertEqual(self.sdk.install({})["base"], 0)
        self.sdk.receive({"t": "version", "v": 3})
        self.assertEqual(self.sdk.patch("a", {"settings.text": "x"})["base"], 3)

    def test_optional_fields_are_omitted(self):
        insert = self.sdk.insert("p", {"id": "n"})
        self.assertNotIn("before", insert)
        self.assertEqual(self.sdk.insert("p", {"id": "n"}, before="b")["before"], "b")
        move = self.sdk.move("a", "b")
        self.assertNotIn("order", move)
        self.assertNotIn("before", move)

    def test_patch_defaults_unset(self):
        self.assertEqual(self.sdk.patch("a", {})["unset"], [])

    def test_receive_dispatches_handlers(self):
        events = []
        faults = []
        resyncs = []
        geometry = []
        self.sdk.on_event(events.append)
        self.sdk.on_fault(lambda code, message: faults.append((code, message)))
        self.sdk.on_resync(resyncs.append)
        self.sdk.on_geometry(geometry.append)
        self.sdk.receive({"t": "event", "nodeId": "n", "action": "action.x", "payload": {"key": "Enter", "ctrlKey": True}})
        self.sdk.receive({"t": "fault", "code": "tree", "message": "bad"})
        self.sdk.receive({"t": "resync", "expect": 7})
        self.sdk.receive({"t": "geometry", "nodeId": "n", "value": {}})
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0]["payload"], {"key": "Enter", "ctrlKey": True})
        self.assertEqual(faults, [("tree", "bad")])
        self.assertEqual(resyncs, [7])
        self.assertEqual(len(geometry), 1)

    def test_receive_event_preserves_collection_identity(self):
        events = []
        self.sdk.on_event(events.append)
        self.sdk.receive(
            {
                "t": "event",
                "nodeId": "button",
                "targetId": "button",
                "collectionId": "list-1",
                "itemKey": "task-42",
                "type": "click",
                "action": "action.open",
            }
        )
        self.assertEqual(events[0]["collectionId"], "list-1")
        self.assertEqual(events[0]["itemKey"], "task-42")


class FocusScrollMessageTest(unittest.TestCase):
    def test_focus_and_scroll_to(self):
        sdk = Sdk()
        self.assertEqual(sdk.focus("a")["t"], "focus")
        self.assertEqual(sdk.focus("a")["at"], "a")
        self.assertEqual(sdk.scroll_to("a", 3, 9)["t"], "scrollTo")
        self.assertEqual(sdk.scroll_to("a", 3, 9)["y"], 9)


if __name__ == "__main__":
    unittest.main()
