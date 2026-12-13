import { describe, expect, it } from "vitest";
import { join, resolve } from "node:path";
import { resolveStaticPath } from "../safe-path.mjs";

const root = resolve("repo");

describe("静态文件路径", () => {
  it("正常路径落在根目录里", () => {
    expect(resolveStaticPath(root, "/apps/demo/index.html")).toBe(join(root, "apps", "demo", "index.html"));
  });

  it("挡住 ../ 越界", () => {
    expect(resolveStaticPath(root, "/../secret.txt")).toBeNull();
    expect(resolveStaticPath(root, "/apps/../../secret.txt")).toBeNull();
  });

  it("挡住同级前缀目录", () => {
    expect(resolveStaticPath(root, "/../repo-evil/secret.txt")).toBeNull();
  });

  it("挡住 NUL", () => {
    expect(resolveStaticPath(root, "/apps/demo/\0index.html")).toBeNull();
  });
});
