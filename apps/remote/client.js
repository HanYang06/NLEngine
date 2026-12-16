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

/**
 * 浏览器这一头只有三件事：开连接、把收到的 JSON 交给引擎、把引擎的消息发回去。
 * 没有业务逻辑，也没有树；断线之后 `reconnect` 会自己再来一次。
 */

const host = new DomHost();
const container = document.getElementById("app");
const status = document.getElementById("status");
const engine = new Engine({ host, container, kinds: basicKinds });
const url = (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws";

reconnect({
  create: () => {
    const ws = new WebSocket(url);
    return {
      send: (data) => {
        if (ws.readyState === 1) ws.send(data);
      },
      onMessage: (cb) => {
        ws.onmessage = (ev) => cb(ev.data);
      },
      onClose: (cb) => {
        ws.onclose = () => cb();
      },
    };
  },
  attach: (socket) => {
    status.textContent = "已连接，等服务端发树…";
    const offTransport = attachEngine(engine, socket);
    // 视口在通道 OPEN 之前发会丢：等第一条 version 回执再补；之后的 resize 交给 observeViewport
    const offViewport = observeViewport(engine, { immediate: false });
    let reported = false;
    // 状态栏跟着引擎版本走；服务端把几何也当成一条 event 发回来
    const offUi = engine.onOutbound((m) => {
      if (m.t === "version") {
        status.textContent = "v" + m.v + " · 节点 " + engine.store.nodes.size + " · 消息来自服务端";
        if (!reported) {
          reported = true;
          engine.reportViewport(readViewport());
        }
      } else if (m.t === "geometry") {
        status.textContent =
          "v" +
          engine.version +
          " · 几何 " +
          Math.round(m.y) +
          "@" +
          Math.round(m.height) +
          " · 节点 " +
          engine.store.nodes.size;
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
