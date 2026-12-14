import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { WebSocketServer } from "ws";
import { Sdk, attachSdk } from "../../packages/sdk-ts/dist/index.js";
import { resolveStaticPath } from "../../tools/safe-path.mjs";

/**
 * 一个最小的"服务端"：SDK 跑在这里，引擎跑在浏览器里。
 * 两边只交换 JSON —— 换成 Python 写这个文件也成立。
 */

const ROOT = process.cwd();
const PORT = Number(process.env.PORT ?? 5182);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

const http = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/favicon.ico") {
      res.writeHead(204).end();
      return;
    }
    let file = decodeURIComponent(url.pathname);
    if (file === "/") file = "/apps/remote/index.html";
    if (file.endsWith("/")) file += "index.html";
    const full = resolveStaticPath(ROOT, file);
    if (!full) {
      res.writeHead(403).end("forbidden");
      return;
    }
    const body = await readFile(full);
    res.writeHead(200, { "content-type": TYPES[extname(full)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
});

const wss = new WebSocketServer({ server: http, path: "/ws" });

wss.on("connection", (ws) => {
  const sdk = new Sdk();
  let items = Array.from({ length: 5 }, (_, i) => ({ id: "n" + i, title: "服务端的第 " + (i + 1) + " 条" }));
  let seq = items.length;

  const doc = () => ({
    schema: "nlframework.tree/1",
    version: 1,
    root: sdk.node("app", {
      order: 0,
      layout: [
        sdk.node("column", {
          order: 10,
          class: "pad grow",
          slot: { gap: 12 },
          layout: [
            sdk.node("text", { order: 10, text: "这棵树的 SDK 跑在 Node 里", kind: "title" }),
            sdk.node("text", {
              order: 20,
              text: "浏览器只负责把 JSON 变成 DOM，一条消息都不用自己造。",
              kind: "muted",
            }),
            sdk.node("text", {
              order: 25,
              text: "",
              kind: "muted",
              bind: { text: "vp.label" },
            }),
            sdk.node("input", { order: 30, placeholder: "过滤…", value: "", on: { input: "action.filter" } }),
            sdk.node("list", {
              order: 40,
              class: "grow",
              collection: sdk.collection({
                source: "ideas.feed",
                key: "id",
                templates: {
                  item: sdk.node("item", { order: 0, bind: { title: "item.title", meta: "item.meta" } }),
                },
              }),
            }),
            sdk.node("row", {
              order: 50,
              spread: true,
              layout: [
                sdk.node("button", {
                  order: 10,
                  text: "+ 加一条（服务端处理）",
                  on: { click: "action.add" },
                }),
                sdk.node("button", { order: 20, text: "清空", on: { click: "action.clear" } }),
              ],
            }),
          ],
        }),
      ],
    }),
    pages: [],
    active: "",
    data: { ideas: { feed: items }, vp: { label: "等待浏览器视口…" } },
  });

  const send = (m) => {
    if (ws.readyState === 1) ws.send(JSON.stringify(m));
  };
  // 传输：发消息走出站，收消息喂给 sdk.receive；引擎要求重来时按它的版本重发整棵树
  attachSdk(
    sdk,
    {
      send: (data) => {
        if (ws.readyState === 1) ws.send(data);
      },
      onMessage: (cb) => {
        ws.on("message", (raw) => cb(String(raw)));
      },
    },
    { reinstall: () => sdk.install(doc()) },
  );

  sdk.onEvent((e) => {
    if (e.action === "action.add") {
      items = [{ id: "s" + ++seq, title: "新的一条 #" + seq, meta: "服务端" }, ...items];
      sdk.data({ ideas: { feed: items } });
    } else if (e.action === "action.clear") {
      items = [];
      sdk.data({ ideas: { feed: items } });
    } else if (e.action === "action.filter") {
      const q = String(e.value ?? "").toLowerCase();
      sdk.data({ ideas: { feed: q ? items.filter((i) => i.title.toLowerCase().includes(q)) : items } });
    }
  });

  sdk.onGeometry((g) => {
    // 几何也从这条路回到服务端——窗口化就是这么算的
    send({
      t: "event",
      nodeId: g.nodeId,
      action: "log.geometry",
      value: Math.round(g.y) + "@" + Math.round(g.height),
    });
  });

  sdk.onViewport((v) => {
    // 服务端看不到 window：视口是引擎回传的。真实应用通常在这里按宽度换树。
    sdk.data({ vp: { label: "服务端收到视口 " + v.width + "×" + v.height } });
  });

  sdk.install(doc());
  console.log("client connected; version " + sdk.version);
});

http.listen(PORT, "127.0.0.1", () => {
  const port = http.address().port;
  console.log("READY http://127.0.0.1:" + port + "/");
});
