import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "**/generated/**", "**/*.d.ts", ".agents/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // 页面脚本跑在浏览器里
    files: ["apps/**/*.js"],
    languageOptions: {
      globals: {
        document: "readonly",
        window: "readonly",
        console: "readonly",
        crypto: "readonly",
        WebSocket: "readonly",
        location: "readonly",
        setTimeout: "readonly",
      },
    },
  },
  {
    // 工具脚本跑在 Node 里，evaluate 的回调跑在浏览器里，两边全局都给上
    files: ["tools/**/*.mjs", "apps/**/*.mjs", "*.config.*"],
    languageOptions: {
      globals: {
        process: "readonly",
        console: "readonly",
        URL: "readonly",
        document: "readonly",
        window: "readonly",
        getComputedStyle: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        fetch: "readonly",
        performance: "readonly",
        Event: "readonly",
        CompositionEvent: "readonly",
        InputEvent: "readonly",
      },
    },
  },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
);
