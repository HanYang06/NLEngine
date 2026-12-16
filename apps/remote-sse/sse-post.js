/**
 * SSE + fetch POST 的 TransportSocket 适配器（仅文本帧，不解析协议消息）。
 * - 收：EventSource 的 message 事件原样交给 onMessage；回调注册前到达的消息先缓存。
 * - 发：fetch POST 按调用顺序串行排队；服务端返回非 2xx 或 fetch 失败时关闭通道并通知 onClose。
 * - close：幂等关闭 EventSource，可由 reconnect.stop() 调用。
 */
export function createSsePostSocket(options) {
  const EventSourceImpl = options.EventSourceImpl ?? window.EventSource;
  const fetchImpl = options.fetchImpl ?? fetch;
  const events = new EventSourceImpl(options.eventsUrl);
  const waiting = [];
  let messageCb = null;
  let closeCb = null;
  let closed = false;
  let sending = Promise.resolve();

  const finish = () => {
    if (closed) return;
    closed = true;
    try {
      events.close();
    } catch {
      // EventSource.close 理论上不抛；这里只保证清理其他资源。
    }
    waiting.length = 0;
    const cb = closeCb;
    closeCb = null;
    messageCb = null;
    if (cb) cb();
  };

  events.onmessage = (event) => {
    if (closed) return;
    const data = typeof event.data === "string" ? event.data : String(event.data);
    if (messageCb) messageCb(data);
    else waiting.push(data);
  };
  events.onerror = () => finish();

  return {
    send(data) {
      if (closed) return;
      sending = sending.then(async () => {
        if (closed) return;
        try {
          const response = await fetchImpl(options.postUrl, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: data,
            credentials: "same-origin",
          });
          if (!response.ok) finish();
        } catch {
          finish();
        }
      });
    },
    onMessage(cb) {
      messageCb = cb;
      for (const data of waiting.splice(0)) cb(data);
    },
    onClose(cb) {
      closeCb = cb;
      if (closed) cb();
    },
    close() {
      finish();
    },
  };
}
