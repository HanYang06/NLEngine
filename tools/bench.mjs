import { arch, cpus, platform, totalmem } from "node:os";
import { basicKinds } from "../packages/components-basic/dist/index.js";
import { Engine } from "../packages/engine/dist/index.js";
import { makeHost } from "./fake-dom.mjs";

const id = (n) => n.toString(16).padStart(16, "0");
const RUNS = 7;

function tree(items, data = {}) {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    root: {
      id: id(1),
      kind: "app",
      order: 0,
      layout: [
        {
          id: id(2),
          kind: "column",
          order: 10,
          layout: [
            {
              id: id(3),
              kind: "list",
              order: 10,
              collection: {
                source: "feed",
                key: "id",
                templates: {
                  item: {
                    id: id(4),
                    kind: "item",
                    order: 0,
                    settings: { title: "", meta: "" },
                    bind: { title: "item.title" },
                  },
                },
              },
            },
            // 单节点 patch 打这个：它有 settings.text，打 column 会走 fault 分支
            { id: id(5), kind: "text", order: 20, settings: { text: "起点" } },
          ],
        },
      ],
    },
    data: {
      feed: Array.from({ length: items }, (_, i) => ({ id: "k" + i, title: "item " + i })),
      ...data,
    },
  };
}

const now = () => performance.now();
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

/** 先热身一次，再跑 RUNS 次取中位数；fn 收到第几次的编号 */
function bench(fn) {
  fn(0);
  const samples = [];
  for (let run = 1; run <= RUNS; run++) {
    const start = now();
    fn(run);
    samples.push(now() - start);
  }
  return median(samples);
}

let faults = 0;
const makeEngine = () => {
  const host = makeHost();
  const container = host.create("div");
  return new Engine({
    host,
    container,
    kinds: basicKinds,
    onFault: (e) => {
      faults++;
      console.error("fault: " + e.name + "：" + e.message);
    },
  });
};

const cpu = cpus()[0]?.model ?? "unknown";
console.log(
  "环境：Node " +
    process.version +
    " · " +
    platform() +
    "/" +
    arch() +
    " · " +
    cpu +
    " · " +
    Math.round(totalmem() / 1024 ** 3) +
    "GB · 每项热身 1 次 + 取 " +
    RUNS +
    " 次中位数",
);
console.log("节点数\t装载 ms\t数组改一条 ms\t单节点 patch ms\t窗口化滚一段 ms");

for (const n of [500, 2000, 10000, 20000, 50000]) {
  // 装载：每次都用新引擎，装完即弃
  const installMs = bench(() => {
    const engine = makeEngine();
    engine.install(tree(n));
  });

  const engine = makeEngine();
  engine.install(tree(n));
  const base = Array.from({ length: n }, (_, i) => ({ id: "k" + i, title: "item " + i }));
  // 数组形态：每次都得把整个数组发一遍（这正是要用 map 的原因）
  const arrays = Array.from({ length: RUNS + 1 }, (_, run) =>
    base.map((item, i) => (i === (run * 37) % n ? { ...item, title: "改 " + run } : item)),
  );
  const dataMs = bench((run) => engine.receive({ t: "data", patch: { feed: arrays[run] } }));

  const patchMs = bench((run) =>
    engine.receive({ t: "patch", at: id(5), set: { "settings.text": "v" + run } }),
  );

  // 窗口化：source 是 { total, offset, items }，每次只换一段
  const total = 50000;
  const windowOf = (offset) => ({
    total,
    offset,
    items: Array.from({ length: 30 }, (_, i) => ({ id: "k" + (offset + i), title: "item " + (offset + i) })),
  });
  const windowed = makeEngine();
  const windowTree = tree(0);
  windowTree.root.layout[0].layout[0].collection.window = { itemHeight: 24 };
  windowTree.data = { feed: windowOf(0) };
  windowed.install(windowTree);
  const windowMs = bench((run) => windowed.receive({ t: "data", patch: { feed: windowOf(run * 25) } }));

  console.log(
    n +
      "\t" +
      installMs.toFixed(1) +
      "\t" +
      dataMs.toFixed(1) +
      "\t" +
      patchMs.toFixed(3) +
      "\t" +
      windowMs.toFixed(3),
  );
}

// map 形态：五万条里改一条，补丁本身就是 O(1)
{
  const engine = makeEngine();
  const map = {};
  for (let i = 0; i < 50000; i++) map["k" + i] = { title: "item " + i };
  const d = tree(0, { feed: map });
  engine.install(d);
  const mapMs = bench((run) =>
    engine.receive({ t: "data", patch: { feed: { k25000: { title: "改 " + run } } } }),
  );
  console.log(
    "map 形态 5 万条，改一条（中位数）：" +
      mapMs.toFixed(3) +
      " ms，本次动了 " +
      engine.stats.patched +
      " 个节点",
  );
}

if (faults > 0) {
  console.error("\n基准里出现 " + faults + " 次 fault，数字不可信");
  process.exit(1);
}
