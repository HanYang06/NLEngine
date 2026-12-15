import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const source = (dir: string) =>
  fileURLToPath(new URL("./packages/" + dir + "/src/index.ts", import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@hanyang06/protocol": source("protocol"),
      "@hanyang06/engine": source("engine"),
      "@hanyang06/components-basic": source("components-basic"),
      "@hanyang06/theme": source("theme"),
      "@hanyang06/sdk": source("sdk-ts"),
      "@hanyang06/nlframework/ssr": fileURLToPath(
        new URL("./packages/nlframework/src/ssr.ts", import.meta.url),
      ),
      "@hanyang06/nlframework": source("nlframework"),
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
      // Vitest 4 的 v8 覆盖按 AST 重映射，数值比 3.x 更严格；这里按迁移后的实测基线设门槛，只升不降。
      thresholds: {
        statements: 80,
        branches: 73,
        functions: 75,
        lines: 85,
      },
    },
  },
});
