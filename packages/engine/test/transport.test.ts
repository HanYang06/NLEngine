import { describe, expect, it } from "vitest";
import { Engine, attachEngine, reconnect, type TransportSocket } from "../src/index.ts";
import { FakeHost, byId, textContent, type FakeEl } from "./fake-host.ts";

const A = "a".repeat(16);
const B = "b".repeat(16);

function makeDoc() {
  return {
    schema: "nlframework.tree/1",
    version: 1,
    pages: [],
    active: "",
    root: {
      id: A,
      kind: "column",
      order: 0,
      layout: [{ id: B, kind: "text", order: 10, settings: { text: "hi" } }],
    },
    data: {},
  };
}

function fakeSocket() {
  const sent: string[] = [];
  let onMsg: ((data: string) => void) | null = null;
  let onClose: (() => void) | null = null;
  const socket: TransportSocket = {
    send: (data) => sent.push(data),
    onMessage: (cb) => {
      onMsg = cb;
    },
    onClose: (cb) => {
      onClose = cb;
    },
  };
  return {
    socket,
    sent,
    receive: (data: unknown) => onMsg!(JSON.stringify(data)),
    close: () => onClose!(),
  };
}

describe("引擎侧传输", () => {
  it("attachEngine：入站 JSON 进引擎，出站消息变成 JSON 字符串", () => {
    const host = new FakeHost();
    const container = host.create("div") as FakeEl;
    const engine = new Engine({ host, container });
    const peer = fakeSocket();
    attachEngine(engine, peer.socket);

    peer.receive({ t: "install", doc: makeDoc() });
    expect(textContent(byId(container, B)!)).toBe("hi");
    expect(peer.sent.map((raw) => JSON.parse(raw).t)).toContain("version");
  });

  it("reconnect：断了按计划重建并重新 attach，stop 之后不再重试", () => {
    const made: Array<ReturnType<typeof fakeSocket>> = [];
    const timers: Array<() => void> = [];
    let attached = 0;
    const controller = reconnect({
      create: () => {
        const peer = fakeSocket();
        made.push(peer);
        return peer.socket;
      },
      attach: () => {
        attached++;
      },
      schedule: (fn) => {
        timers.push(fn);
      },
    });
    expect(made).toHaveLength(1);
    expect(attached).toBe(1);

    made[0]!.close();
    expect(timers).toHaveLength(1); // 断线后排队一次重连
    timers.shift()!();
    expect(made).toHaveLength(2);
    expect(attached).toBe(2);

    controller.stop();
    made[1]!.close();
    expect(timers).toHaveLength(0); // stop 之后不再重试
  });

  it("reconnect.stop 会调用当前通道的可选 close 释放资源", () => {
    let closed = 0;
    const controller = reconnect({
      create: () => ({
        send() {},
        onMessage() {},
        onClose() {},
        close() {
          closed++;
        },
      }),
      attach: () => {},
    });
    controller.stop();
    expect(closed).toBe(1);
  });
});
