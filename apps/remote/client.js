import { Engine, DomHost, bindEvents } from "../../packages/engine/dist/index.js";
import { basicKinds } from "../../packages/components-basic/dist/index.js";

/**
 * 浏览器这一头只有三件事：开连接、把收到的 JSON 交给引擎、把引擎的消息发回去。
 * 没有业务逻辑，也没有树。
 */

const host = new DomHost();
const container = document.getElementById("app");
const status = document.getElementById("status");

const engine = new Engine({ host, container, kinds: basicKinds });
const ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");

let version = 0;

ws.onopen = () => {
  status.textContent = "已连接，等服务端发树…";
};

ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.t === "event" && msg.action === "log.geometry") {
    status.textContent = "v" + version + " · 几何 " + msg.value + " · 节点 " + engine.store.nodes.size;
    return;
  }
  engine.receive(msg);
  if (msg.t === "version") {
    version = msg.v;
    status.textContent = "v" + version + " · 节点 " + engine.store.nodes.size + " · 消息来自服务端";
  }
};

engine.onOutbound((m) => {
  if (ws.readyState === 1) ws.send(JSON.stringify(m));
});

bindEvents(container, engine);
