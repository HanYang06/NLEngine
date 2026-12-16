import {
  Engine,
  DomHost,
  attachEngine,
  bindEvents,
  observeResize,
  observeViewport,
  readViewport,
  reconnect,
} from "../../packages/engine/dist/index.js";
import { basicKinds } from "../../packages/components-basic/dist/index.js";
import { createSsePostSocket } from "./sse-post.js";

/**
 * 浏览器这一头只做接线：SSE 收、POST 发，再把文本交给 attachEngine。
 * 传输适配器只搬 JSON 文本，不解析协议；断线重连/resync 由 reconnect + attachSdk(reinstall) 负责。
 */

const host = new DomHost();
const container = document.getElementById("app");
const status = document.getElementById("status");
const engine = new Engine({ host, container, kinds: basicKinds });
const debug = { socketStarts: 0, resyncs: 0, geometries: 0, geometryValue: "", versions: 0, types: [] };
window.__sseDebug = debug;

reconnect({
  retryMs: 250,
  create: () => {
    debug.socketStarts++;
    return createSsePostSocket({ eventsUrl: "/events", postUrl: "/messages" });
  },
  attach: (socket) => {
    status.textContent = "已连接，等服务端发树…";
    const offTransport = attachEngine(engine, socket);
    const offViewport = observeViewport(engine, { immediate: false });
    let reported = false;
    const offUi = engine.onOutbound((m) => {
      debug.types.push(m.t);
      if (m.t === "version") {
        debug.versions++;
        status.textContent = "v" + m.v + " · 节点 " + engine.store.nodes.size + " · SSE + POST";
        if (!reported) {
          reported = true;
          engine.reportViewport(readViewport());
        }
      } else if (m.t === "geometry") {
        debug.geometries++;
        debug.geometryValue = Math.round(m.y) + "@" + Math.round(m.height);
        status.textContent =
          "v" + engine.version + " · 几何 " + debug.geometryValue + " · 节点 " + engine.store.nodes.size;
      } else if (m.t === "resync") {
        debug.resyncs++;
        status.textContent = "版本不一致，等 resync 重发整棵树…";
      }
    });
    return () => {
      offTransport();
      offViewport();
      offUi();
    };
  },
  onState: (state) => {
    if (state === "retry") status.textContent = "连接断开，重连中…";
  },
});

bindEvents(container, engine, host);
observeResize(container, engine);
