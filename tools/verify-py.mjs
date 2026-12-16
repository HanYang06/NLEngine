import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";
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
let pkgVersion;
try {
  pkgVersion = execFileSync(py, ["-c", "import nl_sdk; print(nl_sdk.__version__)"], {
    encoding: "utf8",
    env: { ...process.env, PYTHONPATH: "packages/sdk-py/src" },
  }).trim();
} catch (error) {
  pkgVersion = "ERR " + String(error instanceof Error ? error.message : error);
}
check("Python 包按 src 布局可导入", pkgVersion === "0.0.1", "v=" + pkgVersion);

check("Python 造出的文档符合 schema 形状", doc.schema === "nlframework.tree/1" && doc.root.kind === "app");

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

// ---------- 发布产物：临时干净 venv 里安装 wheel ----------
const kindsJson = JSON.parse(readFileSync("schema/tree/kinds.json", "utf8"));
const allKinds = [...Object.keys(kindsJson.core ?? {}), ...Object.keys(kindsJson.basic ?? {})].sort();
let tmpRoot = "";
try {
  tmpRoot = mkdtempSync(join(tmpdir(), "nl-sdk-wheel-"));
  const distDir = join(tmpRoot, "dist");
  execFileSync("uv", ["build", "--wheel", "--out-dir", distDir, "packages/sdk-py"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  const wheels = readdirSync(distDir).filter((name) => name.endsWith(".whl"));
  const wheelName = wheels[0] ?? "";
  check(
    "uv build 产出当前版本的 wheel",
    wheels.length === 1 && wheelName.startsWith("nl_sdk-0.0.1-"),
    wheels.join(", "),
  );
  if (!wheelName) throw new Error("没有构建出 wheel");
  const wheel = join(distDir, wheelName);

  const venvDir = join(tmpRoot, "venv");
  execFileSync("uv", ["venv", "--python", py, venvDir], {
    cwd: tmpRoot,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const venvPython = join(
    venvDir,
    process.platform === "win32" ? "Scripts" : "bin",
    process.platform === "win32" ? "python.exe" : "python",
  );
  execFileSync("uv", ["pip", "install", "--python", venvPython, "--no-deps", wheel], {
    cwd: tmpRoot,
    stdio: ["ignore", "pipe", "pipe"],
  });

  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === "PYTHONPATH") delete env[key];
  }
  const probe = [
    "import importlib.metadata as m, json, pathlib, nl_sdk",
    "from nl_sdk import BUILDER_NAMES, Sdk",
    "s = Sdk(new_id=lambda: '0000000000000001')",
    "nodes = s.stack([s.text(text='a'), s.text(text='b')])",
    "meta = m.metadata('nl-sdk')",
    "print(json.dumps({",
    "  'version': nl_sdk.__version__,",
    "  'module': str(pathlib.Path(nl_sdk.__file__).resolve()),",
    "  'requires': m.requires('nl-sdk'),",
    "  'license': meta.get('License-Expression'),",
    "  'licenseFiles': meta.get_all('License-File') or [],",
    "  'builders': list(BUILDER_NAMES),",
    "  'orders': [n['order'] for n in nodes],",
    "  'cardKind': s.card(text='hi')['kind'],",
    "}))",
  ].join("\n");
  const installed = JSON.parse(
    execFileSync(venvPython, ["-c", probe], { cwd: tmpRoot, env, encoding: "utf8" }),
  );
  // Node 的 tmpdir 可能是 8.3 短路径，而 Python 报长路径；用 realpath 统一后再判断归属。
  let fromVenv = false;
  try {
    const rel = relative(realpathSync.native(venvDir), realpathSync.native(installed.module));
    fromVenv = rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
  } catch {
    fromVenv = false;
  }
  check(
    "干净 venv 安装 wheel 后从 site-packages 导入",
    fromVenv && installed.version === "0.0.1",
    JSON.stringify({ module: installed.module, venv: venvDir, version: installed.version, fromVenv }),
  );
  check(
    "wheel 元数据：许可证 MIT、无运行时依赖",
    installed.license === "MIT" &&
      installed.licenseFiles.includes("LICENSE") &&
      (!installed.requires || installed.requires.length === 0),
    JSON.stringify({
      license: installed.license,
      licenseFiles: installed.licenseFiles,
      requires: installed.requires,
    }),
  );
  check(
    "安装后的 SDK：stack 与 per-kind 构建器和 kinds.json 同步",
    JSON.stringify(installed.builders) === JSON.stringify(allKinds) &&
      JSON.stringify(installed.orders) === JSON.stringify([10, 20]) &&
      installed.cardKind === "card",
    "builders=" + installed.builders.length,
  );
} catch (error) {
  const detail =
    error && typeof error === "object" && "stderr" in error ? String(error.stderr) : String(error);
  check("干净 venv 安装 wheel（uv build / uv venv）", false, detail.slice(-1500));
} finally {
  if (tmpRoot) rmSync(tmpRoot, { recursive: true, force: true });
}

const failed = results.filter((r) => !r.ok);
console.log("\n" + (failed.length === 0 ? "ALL PASS" : failed.length + " FAILED"));
process.exit(failed.length === 0 ? 0 : 1);
