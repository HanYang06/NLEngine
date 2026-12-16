import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkRelease, RELEASE_DIRS } from "../check-release.mjs";

const VERSION = "0.1.0-alpha.2";
let root;

function write(rel, text) {
  const file = join(root, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function writePkg(dir, version = VERSION, name) {
  write(
    "packages/" + dir + "/package.json",
    JSON.stringify({
      name:
        name ??
        (dir === "create-nlframework" ? "create-nlframework" : "@hanyang06/" + dir.replace("sdk-ts", "sdk")),
      version,
    }),
  );
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "nl-release-"));
  for (const dir of RELEASE_DIRS) writePkg(dir, dir === "create-nlframework" ? VERSION : VERSION);
  for (const template of ["js", "ts"]) {
    write(
      "packages/create-nlframework/templates/" + template + "/package.json",
      JSON.stringify({
        dependencies: {
          "@hanyang06/nlframework": VERSION,
        },
      }),
    );
  }
  write("packages/create-nlframework/src/index.ts", 'export const VERSION = "' + VERSION + '";\n');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("发布版本检查", () => {
  it("正确的 tag 与 lockstep 版本通过", () => {
    expect(checkRelease(root, "v" + VERSION).errors).toEqual([]);
  });

  it("tag 和版本不一致会报错", () => {
    expect(checkRelease(root, "v0.0.0").errors.join("\n")).toContain("RELEASE_TAG 必须是 v" + VERSION);
  });

  it("workspace 包版本漂移会报错", () => {
    writePkg("engine", "0.1.0-alpha.1");
    expect(checkRelease(root, "v" + VERSION).errors.join("\n")).toContain("workspace 包版本不一致");
  });

  it("模板依赖版本漂移会报错", () => {
    const file = join(root, "packages/create-nlframework/templates/ts/package.json");
    const pkg = JSON.parse(readFileSync(file, "utf8"));
    pkg.dependencies["@hanyang06/nlframework"] = "0.1.0-alpha.1";
    writeFileSync(file, JSON.stringify(pkg));
    expect(checkRelease(root, "v" + VERSION).errors.join("\n")).toContain(
      "模板的 @hanyang06/nlframework 版本",
    );
  });

  it("脚手架 VERSION 常量漂移会报错", () => {
    write("packages/create-nlframework/src/index.ts", 'export const VERSION = "0.1.0-alpha.1";\n');
    expect(checkRelease(root, "v" + VERSION).errors.join("\n")).toContain("create-nlframework 的 VERSION");
  });

  it("模板缺少 @hanyang06 依赖会报错", () => {
    const file = join(root, "packages/create-nlframework/templates/js/package.json");
    const pkg = JSON.parse(readFileSync(file, "utf8"));
    delete pkg.dependencies["@hanyang06/nlframework"];
    writeFileSync(file, JSON.stringify(pkg));
    expect(checkRelease(root, "v" + VERSION).errors.join("\n")).toContain(
      "js 模板缺少聚合依赖 @hanyang06/nlframework",
    );
  });

  it("模板直接依赖子包会报错，聚合入口是唯一 scoped 依赖", () => {
    const file = join(root, "packages/create-nlframework/templates/js/package.json");
    const pkg = JSON.parse(readFileSync(file, "utf8"));
    pkg.dependencies["@hanyang06/theme"] = VERSION;
    writeFileSync(file, JSON.stringify(pkg));
    expect(checkRelease(root, "v" + VERSION).errors.join("\n")).toContain("模板应只依赖聚合入口");
  });
});
