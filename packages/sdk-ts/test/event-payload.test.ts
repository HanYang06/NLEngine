import { describe, expect, it } from "vitest";
import { Sdk, type SdkNode } from "../src/index.ts";
describe("SDK 事件载荷", () => {
  it("receive(event) 把 payload 原样交给 onEvent", () => {
    const sdk = new Sdk();
    const seen: unknown[] = [];
    sdk.onEvent((e) => seen.push(e));
    sdk.receive({
      t: "event",
      nodeId: "a".repeat(16),
      targetId: "b".repeat(16),
      type: "input",
      action: "action.x",
      value: "v",
      payload: { value: "v", checked: false },
    });
    expect(seen[0]).toMatchObject({ type: "input", value: "v", payload: { value: "v", checked: false } });
  });

  it("receive(event) 原样保留 pointerType 与 relatedTargetId", () => {
    const sdk = new Sdk();
    const seen: unknown[] = [];
    sdk.onEvent((e) => seen.push(e));
    sdk.receive({
      t: "event",
      nodeId: "a".repeat(16),
      targetId: "b".repeat(16),
      type: "pointerenter",
      action: "action.peek",
      payload: { pointerType: "mouse", relatedTargetId: "c".repeat(16), clientX: 12, clientY: 34 },
    });
    expect(seen[0]).toMatchObject({
      type: "pointerenter",
      payload: { pointerType: "mouse", relatedTargetId: "c".repeat(16), clientX: 12, clientY: 34 },
    });
  });

  it("receive(event) 保留集合实例的 collectionId 与 itemKey", () => {
    const sdk = new Sdk();
    const seen: unknown[] = [];
    sdk.onEvent((e) => seen.push(e));
    sdk.receive({
      t: "event",
      nodeId: "a".repeat(16),
      targetId: "b".repeat(16),
      collectionId: "c".repeat(16),
      itemKey: "task-42",
      type: "click",
      action: "action.open",
    });
    expect(seen[0]).toMatchObject({ collectionId: "c".repeat(16), itemKey: "task-42" });
  });

  it("SdkNode.on 接受 EventType 中的事件名，拒绝未知事件名", () => {
    const sdk = new Sdk();
    const node = sdk.button({
      text: "按钮",
      on: {
        pointerenter: "a.enter",
        pointerleave: { action: "a.leave", prevent: true },
        focusout: "a.blur",
      },
    });
    expect(node.on?.pointerenter).toBe("a.enter");
    expect(node.on?.pointerleave).toEqual({ action: "a.leave", prevent: true });

    const invalid: SdkNode = {
      id: "d".repeat(16),
      kind: "button",
      on: {
        // @ts-expect-error 未知事件名 hover 不在 EventType 中
        hover: "a.hover",
      },
    };
    expect(invalid.on).toEqual({ hover: "a.hover" });
  });
});
