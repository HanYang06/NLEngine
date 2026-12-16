import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { basicKinds } from "../packages/components-basic/dist/index.js";
import { Engine } from "../packages/engine/dist/index.js";
import { Sdk } from "../packages/sdk-ts/dist/index.js";
import { makeHost } from "./fake-dom.mjs";

/**
 * 确定性性能守卫：不使用墙钟阈值。
 * 固定协议负载在假宿主上重复多个独立会话，断言每条消息后的渲染工作量、
 * 消息数、序列化 JSON 字节数与故障/回源计数都与基线完全一致。
 */

const BASELINE = "bench/perf-baseline.json";
const SCENARIO = {
  name: "protocol-fakehost-v1",
  sessions: 3,
  initialItems: 50,
  steps: ["install:50 map items", "data: change one bound title", "patch: text settings.text"],
};

function runSession() {
  let seq = 0;
  const id = () => (++seq).toString(16).padStart(16, "0");
  const sdk = new Sdk({ newId: id });
  const host = makeHost();
  const container = host.create("div");
  const faults = [];
  let resyncs = 0;
  let messages = 0;
  let bytes = 0;
  const engine = new Engine({
    host,
    container,
    kinds: basicKinds,
    onFault: (error) => faults.push(error.name + ": " + error.message),
  });
  sdk.connect((message) => {
    const raw = JSON.stringify(message);
    messages++;
    bytes += raw.length;
    engine.receive(message);
  });
  engine.onOutbound((message) => {
    const raw = JSON.stringify(message);
    messages++;
    bytes += raw.length;
    if (message.t === "resync") resyncs++;
    sdk.receive(message);
  });

  const feed = {};
  for (let i = 0; i < SCENARIO.initialItems; i++) feed["k" + i] = { title: "item " + i };
  const item = sdk.node("item", { order: 0, bind: { title: "item.title" } });
  const list = sdk.node("list", {
    order: 10,
    collection: sdk.collection({ source: "feed", key: "id", templates: { item } }),
  });
  const label = sdk.node("text", { order: 20, text: "起点" });
  const root = sdk.node("app", { order: 0, layout: [list, label] });
  const doc = sdk.document(root, { data: { feed } });
  sdk.install(doc);
  const afterInstall = {
    version: engine.version,
    stats: { ...engine.stats },
    messages,
    bytes,
  };

  sdk.data({ feed: { k1: { title: "改" } } });
  const afterData = {
    version: engine.version,
    stats: { ...engine.stats },
    messages,
    bytes,
  };

  sdk.patch(label.id, { "settings.text": "改过" });
  const afterPatch = {
    version: engine.version,
    stats: { ...engine.stats },
    messages,
    bytes,
  };
  return { afterInstall, afterData, afterPatch, faults, resyncs, messages, bytes };
}

const results = Array.from({ length: SCENARIO.sessions }, () => runSession());
const uniform = results.every((result) => JSON.stringify(result) === JSON.stringify(results[0]));
const baselineData = {
  scenario: SCENARIO,
  capturedAt: new Date().toISOString(),
  note: "确定性守卫：只锁 renderer counts、消息数、JSON 字节与 fault/resync 数，不作墙钟断言。",
  perSession: results[0],
  totals: {
    sessions: results.length,
    messages: results.reduce((n, r) => n + r.messages, 0),
    bytes: results.reduce((n, r) => n + r.bytes, 0),
  },
};

const updating = process.argv.includes("--update");
if (updating) {
  mkdirSync(dirname(BASELINE), { recursive: true });
  writeFileSync(BASELINE, JSON.stringify(baselineData, null, 2) + "\n");
  console.log("wrote " + BASELINE);
  process.exit(0);
}

if (!existsSync(BASELINE)) {
  console.error("缺少确定性性能基线：" + BASELINE);
  process.exit(1);
}
const baseline = JSON.parse(readFileSync(BASELINE, "utf8"));
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) {
    failed++;
    console.error("FAIL " + name + (detail ? "  " + detail : ""));
  } else console.log("PASS " + name + (detail ? "  " + detail : ""));
};
check("会话之间确定性结果完全一致", uniform);
check(
  "场景参数与基线一致",
  JSON.stringify(baseline.scenario) === JSON.stringify(SCENARIO),
  JSON.stringify({ expected: baseline.scenario, actual: SCENARIO }),
);
check(
  "install 后 fault/resync 均为 0",
  results.every((r) => r.faults.length === 0 && r.resyncs === 0),
  JSON.stringify(results[0]?.faults),
);
for (const [name, expected] of Object.entries(baseline.perSession)) {
  if (name === "faults" || name === "resyncs") continue;
  const actual = results[0][name];
  check(
    "每会话 " + name + " 与基线一致",
    JSON.stringify(actual) === JSON.stringify(expected),
    JSON.stringify({ expected, actual }),
  );
}
check(
  "总会话消息数/字节数与基线一致",
  baselineData.totals.messages === baseline.totals.messages &&
    baselineData.totals.bytes === baseline.totals.bytes,
  JSON.stringify({ expected: baseline.totals, actual: baselineData.totals }),
);
if (failed > 0) {
  console.error("\n确定性性能守卫 FAIL（" + failed + " 项）");
  process.exit(1);
}
console.log(
  "\n确定性性能守卫 PASS · sessions=" +
    SCENARIO.sessions +
    " · messages=" +
    baselineData.totals.messages +
    " · bytes=" +
    baselineData.totals.bytes,
);
