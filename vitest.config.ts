import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const source = (dir: string) =>
  fileURLToPath(new URL("./packages/" + dir + "/src/index.ts", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@nl/protocol": source("protocol"),
      "@nl/engine": source("engine"),
      "@nl/components-basic": source("components-basic"),
      "@nl/theme": source("theme"),
      "@nl/sdk": source("sdk-ts"),
    },
  },
  test: {
    include: ["packages/*/test/**/*.test.ts", "tools/test/**/*.test.mjs"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["packages/*/src/**/*.ts"],
      // 纯类型/转发文件没有可执行语句；一旦它们出现运行时代码，删掉对应 exclude。
      exclude: [
        "packages/engine/src/types.ts",
        "packages/engine/src/host.ts",
        "packages/engine/src/protocol.ts",
        "packages/protocol/src/index.ts",
      ],
      reporter: ["text", "json-summary", "lcov"],
      reportsDirectory: "coverage",
      thresholds: {
        statements: 85,
        branches: 80,
        functions: 78,
        lines: 85,
      },
    },
  },
});
