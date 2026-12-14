import { describe, expect, it } from "vitest";
import { Sdk } from "../src/index.ts";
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
});
