import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { Sdk, attachSdk } from "../../packages/sdk-ts/dist/index.js";
import { resolveStaticPath } from "../../tools/safe-path.mjs";

/**
 * 非 WebSocket 的远程驱动示例：
 * - GET /events：SSE 长连接，服务端 -> 浏览器（每条消息是一行 data: JSON）
 * - POST /messages：浏览器 -> 服务端（请求体是 JSON 文本）
 * 传输层只搬文本；attachSdk/attachEngine 负责 JSON 解析与协议语义。
 */

const ROOT = process.cwd();
const PORT = Number(process.env.PORT ?? 5183);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};
const SESSION_COOKIE = "nl_sse_sid";
const sessions = new Map();

function readSessionId(req) {
  const match = new RegExp("(?:^|;\\s*)" + SESSION_COOKIE + "=([^;]+)").exec(req.headers.cookie ?? "");
  return match ? decodeURIComponent(match[1]) : null;
}

function writeEvent(res, data) {
  for (const line of data.split(/\r?\n/)) res.write("data: " + line + "\n");
  res.write("\n");
}

function openSession(res, sid) {
  const sdk = new Sdk();
  let items = Array.from({ length: 5 }, (_, i) => ({ id: "n" + i, title: "服务端的第 " + (i + 1) + " 条" }));
  let seq = items.length;
  let receive = () => {};
  let closed = false;
  const send = (data) => {
    if (!closed) writeEvent(res, data);
  };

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
            sdk.node("text", { order: 10, text: "这棵树的 SDK 跑在 Node 里，走 SSE + POST", kind: "title" }),
            sdk.node("text", {
              order: 20,
              text: "浏览器只负责把 JSON 变成 DOM；传输只搬文本，协议语义由 attachSdk/attachEngine 处理。",
              kind: "muted",
            }),
            sdk.node("text", { order: 25, text: "", kind: "muted", bind: { text: "vp.label" } }),
            sdk.node("text", { order: 26, text: "", kind: "muted", bind: { text: "geo.label" } }),
            sdk.node("input", { order: 30, placeholder: "过滤…", value: "", on: { input: "action.filter" } }),
            sdk.node("list", {
              order: 40,
              class: "grow",
              slot: { scroll: "y", maxSize: { height: 160 } },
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
    data: { ideas: { feed: items }, vp: { label: "等待浏览器视口…" }, geo: { label: "等待浏览器几何…" } },
  });

  attachSdk(
    sdk,
    {
      send,
      onMessage: (cb) => {
        receive = cb;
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
    sdk.data({ geo: { label: "服务端收到几何 " + Math.round(g.y) + "@" + Math.round(g.height) } });
  });

  sdk.onViewport((v) => {
    sdk.data({ vp: { label: "服务端收到视口 " + v.width + "×" + v.height } });
  });

  sessions.set(sid, { receive: (data) => receive(data) });
  res.on("close", () => {
    closed = true;
    sessions.delete(sid);
  });
  sdk.install(doc());
}

const http = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/favicon.ico") {
      res.writeHead(204).end();
      return;
    }
    if (process.env.NL_BENCH_STATS === "1" && url.pathname === "/debug/stats" && req.method === "GET") {
      if (url.searchParams.get("gc") === "1") globalThis.gc?.();
      const memory = process.memoryUsage();
      const cpu = process.cpuUsage();
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify({ rss: memory.rss, heapUsed: memory.heapUsed, sessions: sessions.size, cpu }));
      return;
    }
    if (url.pathname === "/events" && req.method === "GET") {
      const sid = randomUUID();
      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
        "x-accel-buffering": "no",
        "set-cookie": SESSION_COOKIE + "=" + encodeURIComponent(sid) + "; HttpOnly; Path=/; SameSite=Lax",
      });
      res.flushHeaders();
      res.write(": connected\n\n");
      openSession(res, sid);
      return;
    }
    if (url.pathname === "/messages" && req.method === "POST") {
      const sid = readSessionId(req);
      const session = sid ? sessions.get(sid) : undefined;
      if (!session) {
        res.writeHead(410, { "content-type": "text/plain; charset=utf-8" }).end("session gone");
        return;
      }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      session.receive(Buffer.concat(chunks).toString("utf8"));
      res.writeHead(204, { "cache-control": "no-store" }).end();
      return;
    }
    let file = decodeURIComponent(url.pathname);
    if (file === "/") file = "/apps/remote-sse/index.html";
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
    if (!res.headersSent) res.writeHead(404).end("not found");
    else res.end();
  }
});

http.listen(PORT, "127.0.0.1", () => {
  const port = http.address().port;
  console.log("READY http://127.0.0.1:" + port + "/");
});
