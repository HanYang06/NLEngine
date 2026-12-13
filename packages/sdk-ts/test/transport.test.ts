import { describe, expect, it } from "vitest";
import { Sdk, attachSdk } from "../src/index.ts";

const counter = () => {
  let n = 0;
  return () => (++n).toString(16).padStart(16, "0");
};

function fakeSocket() {
  const sent: string[] = [];
  let onMsg: ((data: string) => void) | null = null;
  return {
    socket: {
      send: (data: string) => sent.push(data),
      onMessage: (cb: (data: string) => void) => {
        onMsg = cb;
      },
    },
    sent,
    receive: (data: unknown) => onMsg!(JSON.stringify(data)),
  };
}

describe("SDK 侧传输", () => {
  it("attachSdk：发消息、收事件，resync 时按引擎版本重装", () => {
    const sdk = new Sdk({ newId: counter() });
    const peer = fakeSocket();
    const events: string[] = [];
    sdk.onEvent((e) => events.push(e.action));
    let reinstalls = 0;
    attachSdk(sdk, peer.socket, {
      reinstall: () => {
        reinstalls++;
        sdk.install(sdk.document(sdk.app()));
      },
    });

    sdk.install(sdk.document(sdk.app()));
    expect(JSON.parse(peer.sent[0]!).t).toBe("install");
    expect(JSON.parse(peer.sent[0]!).base).toBe(0);

    peer.receive({ t: "event", nodeId: "a".repeat(16), type: "click", action: "action.x" });
    expect(events).toEqual(["action.x"]);

    // 引擎说「我在第 7 版」：SDK 对齐版本后重发整棵树，base 就是 7
    peer.receive({ t: "resync", expect: 7 });
    expect(reinstalls).toBe(1);
    expect(sdk.version).toBe(7);
    expect(JSON.parse(peer.sent.at(-1)!)).toMatchObject({ t: "install", base: 7 });
  });
});
