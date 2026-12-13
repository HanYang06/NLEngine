import { describe, expect, it } from "vitest";
import { BREAKPOINTS, Sdk, breakpointOf } from "../src/index.ts";

describe("视口与断点", () => {
  it("收到 viewport 触发回调，退订后不再触发", () => {
    const sdk = new Sdk();
    const seen: Array<{ width: number; dpr: number }> = [];
    const off = sdk.onViewport((v) => seen.push(v));
    sdk.receive({ t: "viewport", width: 390, height: 844, dpr: 3, orientation: "portrait" });
    expect(seen).toEqual([{ width: 390, height: 844, dpr: 3, orientation: "portrait" }]);
    // 旁路消息：不能把版本号当成一次更新
    expect(sdk.version).toBe(0);
    off();
    sdk.receive({ t: "viewport", width: 1280, height: 720, dpr: 1, orientation: "landscape" });
    expect(seen).toHaveLength(1);
  });

  it("breakpointOf 边界与常量", () => {
    expect(BREAKPOINTS).toEqual({ md: 640, lg: 1024 });
    expect(breakpointOf(0)).toBe("sm");
    expect(breakpointOf(639)).toBe("sm");
    expect(breakpointOf(640)).toBe("md");
    expect(breakpointOf(1023)).toBe("md");
    expect(breakpointOf(1024)).toBe("lg");
    expect(breakpointOf(Number.NaN)).toBe("sm");
  });
});
