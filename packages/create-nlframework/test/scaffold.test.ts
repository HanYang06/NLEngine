import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_TARGET,
  helpText,
  nextSteps,
  parseArgs,
  scaffold,
  validateProjectName,
  VERSION,
} from "../src/index.ts";

const dirs: string[] = [];
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "nl-create-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("parseArgs", () => {
  it("缺省目录与模板", () => {
    expect(parseArgs([])).toEqual({ target: DEFAULT_TARGET, template: "js", help: false, version: false });
  });

  it("接受目录与等号形式模板", () => {
    expect(parseArgs(["my-app", "--template=js"]).target).toBe("my-app");
    expect(parseArgs(["--template", "js", "my-app"]).template).toBe("js");
    expect(parseArgs(["--template", "ts"]).template).toBe("ts");
  });

  it("帮助与版本不要求目标", () => {
    expect(parseArgs(["--help"]).help).toBe(true);
    expect(parseArgs(["-v"]).version).toBe(true);
  });

  it("拒绝未知模板与未知选项", () => {
    expect(() => parseArgs(["--template", "vue"])).toThrow(/不支持的模板/);
    expect(() => parseArgs(["--nope"])).toThrow(/未知选项/);
    expect(() => parseArgs(["a", "b"])).toThrow(/只能指定一个目标目录/);
  });
});

describe("validateProjectName", () => {
  it("接受常见包名", () => {
    expect(() => validateProjectName("my-app")).not.toThrow();
    expect(() => validateProjectName("@me/my-app")).not.toThrow();
  });

  it("拒绝大写与非法字符", () => {
    expect(() => validateProjectName("MyApp")).toThrow(/不能作为 npm 包名/);
    expect(() => validateProjectName("my app")).toThrow();
  });
});

describe("scaffold", () => {
  it("在空目录生成 js 模板并替换项目名占位符", () => {
    const cwd = tempDir();
    const result = scaffold({ cwd, target: "my-app", template: "js" });
    expect(result.name).toBe("my-app");
    expect(result.directory).toBe(join(cwd, "my-app"));
    expect(result.files).toContain("package.json");
    expect(result.files).toContain("src/main.js");
    expect(result.files).toContain(".gitignore");
    expect(result.files).not.toContain("_gitignore");

    const generatedPkg = JSON.parse(readFileSync(join(result.directory, "package.json"), "utf8"));
    expect(generatedPkg.name).toBe("my-app");
    expect(generatedPkg.dependencies["@nlframework/engine"]).toBe(VERSION);
    expect(generatedPkg.devDependencies.vite).toBeTruthy();
    for (const rel of result.files.filter(
      (f) => f.endsWith(".js") || f.endsWith(".json") || f.endsWith(".html"),
    )) {
      expect(readFileSync(join(result.directory, rel), "utf8")).not.toContain("__PROJECT_NAME__");
    }
  });

  it("ts 模板带 main.ts 与 tsconfig.json", () => {
    const cwd = tempDir();
    const result = scaffold({ cwd, target: "typed-app", template: "ts" });
    expect(result.files).toContain("src/main.ts");
    expect(result.files).toContain("tsconfig.json");
    expect(result.files).not.toContain("src/main.js");
    const tsconfig = JSON.parse(readFileSync(join(result.directory, "tsconfig.json"), "utf8"));
    expect(tsconfig.compilerOptions.strict).toBe(true);
    const generatedPkg = JSON.parse(readFileSync(join(result.directory, "package.json"), "utf8"));
    expect(generatedPkg.devDependencies.typescript).toBeTruthy();
    expect(String(generatedPkg.scripts.build)).toContain("tsc --noEmit");
  });

  it("允许已存在但为空的目录", () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, "empty"));
    const result = scaffold({ cwd, target: "empty", template: "js" });
    expect(existsSync(join(result.directory, "index.html"))).toBe(true);
  });

  it("拒绝非空目录且不覆盖已有文件", () => {
    const cwd = tempDir();
    mkdirSync(join(cwd, "busy"));
    writeFileSync(join(cwd, "busy", "keep.txt"), "keep");
    expect(() => scaffold({ cwd, target: "busy", template: "js" })).toThrow(/不是空的/);
    expect(readFileSync(join(cwd, "busy", "keep.txt"), "utf8")).toBe("keep");
  });

  it("非法目录名不创建目录", () => {
    const cwd = tempDir();
    expect(() => scaffold({ cwd, target: "BadName", template: "js" })).toThrow(/不能作为 npm 包名/);
    expect(existsSync(join(cwd, "BadName"))).toBe(false);
  });
});

describe("提示", () => {
  it("nextSteps 给出 cd / install / dev", () => {
    expect(nextSteps(join(tempDir(), "my-app"), process.cwd())).toContain("npm install");
    const dir = tempDir();
    expect(nextSteps(dir, dir)).toEqual(["npm install", "npm run dev"]);
  });

  it("helpText 指向 npm create 命令", () => {
    expect(helpText()).toContain("npm create nlframework@latest");
  });

  it("VERSION 与 package.json 一致", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    expect(pkg.version).toBe(VERSION);
  });
});
