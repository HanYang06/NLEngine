import { execFileSync } from "node:child_process";
import { basicKinds } from "../packages/components-basic/dist/index.js";
import { Engine } from "../packages/engine/dist/index.js";
import { Sdk } from "../packages/sdk-ts/dist/index.js";
import { makeHost, byId, texts } from "./fake-dom.mjs";
import { requirePython } from "./python.mjs";

/**
 * 跨语言验证：树由 Python 造，引擎是 JS 的。
 * 这条通过，就说明协议真的可移植 —— 换语言只要照形状发 JSON。
 */

const py = requirePython();

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok });
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? "  " + detail : ""));
};

const raw = execFileSync(py, ["packages/sdk-py/example.py"], { encoding: "utf8" });
const { doc, window, messages, version, events } = JSON.parse(raw);

// 包结构：src 布局能被正常导入，版本和 pyproject 对齐
let pkgVersion = "";
try {
  pkgVersion = execFileSync(py, ["-c", "import nl_sdk; print(nl_sdk.__version__)"], {
    encoding: "utf8",
    env: { ...process.env, PYTHONPATH: "packages/sdk-py/src" },
  }).trim();
} catch (error) {
  pkgVersion = "ERR " + String(error instanceof Error ? error.message : error);
}
check("Python 包按 src 布局可导入", pkgVersion === "0.0.1", "v=" + pkgVersion);

check("Python 造出的文档符合 schema 形状", doc.schema === "nlengine.tree/1" && doc.root.kind === "app");

const host = makeHost();
const container = host.create("div");
const engine = new Engine({ host, container, kinds: basicKinds });
engine.install(doc);

const list = byId(container, doc.root.layout[0].layout[2].id);
check("Python 造的树在引擎里渲染出来", !!list, "list=" + (list ? "yes" : "no"));
check("集合按 Python 给的数据展开", list && list.first !== null, "");
check(
  "文字对得上",
  texts(container).includes("来自 Python 的第一条") && texts(container).includes("这棵树是 Python 造的"),
);

// 两边的窗口切片规则必须一致
const sdk = new Sdk();
const tsWindow = sdk.windowSlice(
  Array.from({ length: 100 }, (_, i) => i),
  {
    offset: 400,
    viewport: 200,
    itemHeight: 20,
    overscan: 0,
  },
);
check(
  "窗口切片规则两边一致",
  window.offset === tsWindow.offset && window.count === tsWindow.items.length,
  "py=" + window.offset + "/" + window.count + " ts=" + tsWindow.offset + "/" + tsWindow.items.length,
);

check(
  "Python 消息带 base / insert / move",
  messages.insert.base === 0 &&
    messages.insert.before === "sibling" &&
    messages.move.base === 0 &&
    messages.move.before === "c",
  JSON.stringify(messages),
);
check(
  "Python receive 更新 version / event",
  version === 7 && events.length === 1 && events[0].action === "action.x",
  "v=" + version + " events=" + events.length,
);

// 发一条 patch 消息过去
const titleId = doc.root.layout[0].layout[0].id;
engine.receive({ t: "patch", at: titleId, set: { "settings.text": "被改过" } });
check(
  "Python 的节点 id 能用来 patch",
  engine.node(titleId).settings.text === "被改过",
  "text=" + engine.node(titleId).settings.text,
);

check("假宿主没有 DOM 依赖", host.created > 0 && container.first !== null);

const failed = results.filter((r) => !r.ok);
console.log("\n" + (failed.length === 0 ? "ALL PASS" : failed.length + " FAILED"));
process.exit(failed.length === 0 ? 0 : 1);
