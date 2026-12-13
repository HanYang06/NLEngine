import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BREAKPOINTS } from "../src/index.ts";

const breakpointValues = new Set<number>(Object.values(BREAKPOINTS));

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "dist" || entry.name === "node_modules") return [];
      return cssFiles(full);
    }
    return entry.name.endsWith(".css") ? [full] : [];
  });
}

describe("响应式 CSS 与断点常量", () => {
  it("所有视口媒体查询的宽度阈值都来自 BREAKPOINTS", () => {
    const files = [...cssFiles("packages"), ...cssFiles("apps/responsive")];
    const found: Array<{ file: string; value: number }> = [];
    for (const file of files) {
      const css = readFileSync(file, "utf8");
      for (const m of css.matchAll(/@media[^{]*?width\s*[<>]=?\s*(\d+)px/g)) {
        found.push({ file, value: Number(m[1]) });
      }
    }
    for (const { file, value } of found) {
      expect(breakpointValues.has(value), file + " 里的 " + value + " 不在 BREAKPOINTS").toBe(true);
    }
    expect(found.map((f) => f.value)).toEqual(expect.arrayContaining([BREAKPOINTS.md, BREAKPOINTS.lg]));
  });

  it("容器查询与移动端基线有明确入口", () => {
    const base = readFileSync("packages/engine/styles/base.css", "utf8");
    expect(base).toMatch(/\.nl-cq\s*\{[^}]*container-type:\s*inline-size/);
    expect(base).toMatch(/@media \(pointer: coarse\)/);
    expect(base).toMatch(/100dvh/);
    expect(base).toMatch(/@media \(hover: hover\)/);

    const layout = readFileSync("packages/sdk-ts/styles/layout.css", "utf8");
    expect(layout).toMatch(/@media \(width < 640px\)/);
  });
});
