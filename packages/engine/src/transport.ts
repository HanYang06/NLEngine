import type { Engine } from "./engine.js";
import type { InboundMessage } from "./protocol.js";

/** 一条双向文本通道；浏览器 WebSocket、Node ws、测试假 socket 都能包出来 */
export interface TransportSocket {
  send(data: string): void;
  onMessage(cb: (data: string) => void): void;
  onClose(cb: () => void): void;
  /** 可选优雅关闭（例如关闭 EventSource/长连接）；reconnect.stop 会调用，adapter 应幂等。 */
  close?(): void;
}

/**
 * 把引擎接到通道上：收到的 JSON 交给 `engine.receive`，引擎发出的每条消息 `JSON.stringify` 后发出去。
 * 返回的是「只关掉出站订阅」的函数——通道本身归调用方管。
 */
export function attachEngine(engine: Engine, socket: TransportSocket): () => void {
  const off = engine.onOutbound((m) => socket.send(JSON.stringify(m)));
  socket.onMessage((data) => {
    let msg: unknown;
    try {
      msg = JSON.parse(data);
    } catch {
      return; // 坏 JSON 直接丢，别把引擎带崩
    }
    engine.receive(msg as InboundMessage);
  });
  return off;
}

export interface ReconnectOptions {
  /** 每次重连都建一条新通道 */
  create: () => TransportSocket;
  /** 接上之后做什么（通常返回 attachEngine 的清理函数） */
  attach: (socket: TransportSocket) => (() => void) | void;
  retryMs?: number;
  /** 测试注入：默认 setTimeout */
  schedule?: (fn: () => void, ms: number) => unknown;
  onState?: (state: "open" | "retry") => void;
}

/**
 * 断线重连：通道一断就按 `retryMs` 再建一条并重新接上。
 * 重连之后服务端发来的第一棵树版本多半对不上，引擎会回 `resync`，
 * 服务端按 `expect` 重发 install 即可自愈（见 attachSdk 的 reinstall）。
 */
export function reconnect(opts: ReconnectOptions): { stop: () => void } {
  const retryMs = opts.retryMs ?? 800;
  const schedule = opts.schedule ?? ((fn, ms) => setTimeout(fn, ms as number));
  let stopped = false;
  let current: TransportSocket | null = null;
  let detach: (() => void) | null = null;

  const open = (): void => {
    if (stopped) return;
    const socket = opts.create();
    current = socket;
    opts.onState?.("open");
    const cleanup = opts.attach(socket);
    detach = typeof cleanup === "function" ? cleanup : null;
    socket.onClose(() => {
      if (stopped || current !== socket) return;
      current = null;
      detach?.();
      detach = null;
      opts.onState?.("retry");
      schedule(open, retryMs);
    });
  };

  open();
  return {
    stop() {
      stopped = true;
      detach?.();
      detach = null;
      const socket = current;
      current = null;
      socket?.close?.();
    },
  };
}
