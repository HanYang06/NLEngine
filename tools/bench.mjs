import { Engine } from "../packages/engine/dist/index.js";

// 假宿主：用兄弟指针，保证 first/next 是 O(1)——
// 否则测出来的会是宿主自己的平方，不是引擎的。
function makeHost() {
  const mk = () => ({
    tag: "",
    attrs: new Map(),
    text: "",
    parent: null,
    prev: null,
    next: null,
    first: null,
    last: null,
  });
  return {
    created: 0,
    create() {
      this.created++;
      return mk();
    },
    setText() {},
    setAttr() {},
    setClass() {},
    setVar() {},
    insert(p, c, before) {
      if (c.parent) this.remove(c.parent, c);
      c.parent = p;
      if (!before) {
        c.prev = p.last;
        c.next = null;
        if (p.last) p.last.next = c;
        else p.first = c;
        p.last = c;
      } else {
        c.next = before;
        c.prev = before.prev;
        if (before.prev) before.prev.next = c;
        else p.first = c;
        before.prev = c;
      }
    },
    remove(p, c) {
      if (c.prev) c.prev.next = c.next;
      else if (p.first === c) p.first = c.next;
      if (c.next) c.next.prev = c.prev;
      else if (p.last === c) p.last = c.prev;
      c.parent = c.prev = c.next = null;
    },
    first(el) {
      return el.first;
    },
    next(el) {
      return el.next;
    },
    clear(el) {
      el.first = el.last = null;
    },
    destroy() {},
  };
}

const id = (n) => n.toString(16).padStart(16, "0");

function tree(items) {
  return {
    schema: "nlengine.tree/1",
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
          ],
        },
      ],
    },
    data: { feed: Array.from({ length: items }, (_, i) => ({ id: "k" + i, title: "item " + i })) },
  };
}

const time = (fn) => {
  const t = performance.now();
  fn();
  return performance.now() - t;
};

console.log("节点数\t装载 ms\t改一条数据 ms\t单节点 patch ms\t本次新建");
for (const n of [500, 2000, 10000, 20000, 50000]) {
  const host = makeHost();
  const container = host.create("div");
  const engine = new Engine({ host, container });

  const t1 = time(() => engine.install(tree(n)));
  const bigger = Array.from({ length: n }, (_, i) => ({ id: "k" + i, title: "item " + i }));
  bigger.push({ id: "new", title: "新" });
  const t2 = time(() => engine.receive({ t: "data", patch: { feed: bigger } }));
  const created = engine.stats.created;
  const t3 = time(() => engine.receive({ t: "patch", at: id(2), set: { "settings.text": "x" } }));
  console.log(n + "\t" + t1.toFixed(1) + "\t" + t2.toFixed(1) + "\t" + t3.toFixed(2) + "\t" + created);
}

// ---- 窗口化：五万条里只留 30 条 ----
{
  const host = makeHost();
  const container = host.create("div");
  const engine = new Engine({ host, container });
  const total = 50000;
  const windowOf = (offset) => ({
    total,
    offset,
    items: Array.from({ length: 30 }, (_, i) => ({ id: "k" + (offset + i), title: "item " + (offset + i) })),
  });
  const d = tree(0);
  d.root.layout[0].layout[0].collection.window = { itemHeight: 24 };
  d.data = { feed: windowOf(0) };
  engine.install(d);

  const t = time(() => engine.receive({ t: "data", patch: { feed: windowOf(25) } }));
  console.log(
    "窗口化 5 万条，滚一段：" + t.toFixed(2) + " ms（树里节点 " + engine.store.nodes.size + " 个）",
  );
}

// ---- map 形态：五万条里改一条 ----
{
  const host = makeHost();
  const container = host.create("div");
  const engine = new Engine({ host, container });
  const map = {};
  for (let i = 0; i < 50000; i++) map["k" + i] = { title: "item " + i };
  const d = tree(0);
  d.data = { feed: map };
  engine.install(d);

  const t = time(() => engine.receive({ t: "data", patch: { feed: { k25000: { title: "改了这一条" } } } }));
  console.log("map 形态 5 万条，改一条：" + t.toFixed(3) + " ms（动了 " + engine.stats.patched + " 个节点）");
}
