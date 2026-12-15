import { describe, expect, it } from "vitest";
import * as aggregate from "../src/index.ts";
import * as basic from "../src/components-basic.ts";
import * as engine from "../src/engine.ts";
import * as protocol from "../src/protocol.ts";
import * as sdk from "../src/sdk.ts";
import * as theme from "../src/theme.ts";

describe("@hanyang06/nlframework 聚合入口", () => {
  it("根入口重导出 engine / components-basic / theme 与 Sdk", () => {
    expect(aggregate.Engine).toBe(engine.Engine);
    expect(aggregate.DomHost).toBe(engine.DomHost);
    expect(aggregate.bindEvents).toBe(engine.bindEvents);
    expect(aggregate.defineKind).toBe(engine.defineKind);
    expect(aggregate.basicKinds).toBe(basic.basicKinds);
    expect(aggregate.createThemeController).toBe(theme.createThemeController);
    expect(aggregate.defineTheme).toBe(theme.defineTheme);
    expect(aggregate.Sdk).toBe(sdk.Sdk);
    expect(aggregate.sdk.Sdk).toBe(sdk.Sdk);
  });

  it("子路径完整镜像各自的包，命名空间可拿到完整导出", () => {
    expect(engine.Engine).toBe(aggregate.Engine);
    expect(sdk.Handle).toBeTypeOf("function");
    expect(sdk.createApp).toBeTypeOf("function");
    expect(aggregate.protocol.EVENT_TYPES).toBe(protocol.EVENT_TYPES);
    expect(aggregate.EVENT_TYPES).toBe(protocol.EVENT_TYPES);
    expect(aggregate.sdk.createApp).toBe(sdk.createApp);
    expect(theme.ThemeController).toBeTypeOf("function");
    expect(basic.basicKinds).toBe(aggregate.basicKinds);
  });
});
