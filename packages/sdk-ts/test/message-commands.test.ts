import { describe, expect, it } from "vitest";
import { Sdk } from "../src/index.ts";
describe("focus / scrollTo 消息", () => {
  it("发送带 base 的新命令消息", () => {
    const sdk = new Sdk();
    const sent: Array<Record<string, unknown>> = [];
    sdk.connect((m) => sent.push(m as unknown as Record<string, unknown>));
    sdk.receive({ t: "version", v: 4 });
    sdk.focus("a".repeat(16));
    sdk.scrollTo("a".repeat(16), 3, 9);
    expect(sent[0]).toMatchObject({ t: "focus", at: "a".repeat(16), base: 4 });
    expect(sent[1]).toMatchObject({ t: "scrollTo", at: "a".repeat(16), x: 3, y: 9, base: 5 });
  });
});
