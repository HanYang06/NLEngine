import type { Down, Sdk } from "./index.js";

/** SDK 这头的双向文本通道；服务端用 ws / 测试用假 socket 都行 */
export interface SdkSocket {
  send(data: string): void;
  onMessage(cb: (data: string) => void): void;
}

export interface AttachSdkOptions {
  /** 引擎要求重来时，用它重发整棵树（一般是 `() => sdk.install(doc())`） */
  reinstall?: () => void;
}

/**
 * 把 SDK 接到通道上：发消息就走 socket，收到的 JSON 喂给 `sdk.receive`；
 * 收到引擎的 `resync` 时按 `reinstall` 重发整棵树——版本此时已经被对齐到引擎的 expect。
 */
export function attachSdk(sdk: Sdk, socket: SdkSocket, opts: AttachSdkOptions = {}): void {
  sdk.connect((m) => socket.send(JSON.stringify(m)));
  socket.onMessage((data) => {
    let msg: unknown;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    sdk.receive(msg as Down);
  });
  sdk.onResync(() => {
    opts.reinstall?.();
  });
}
