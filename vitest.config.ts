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
  },
});
