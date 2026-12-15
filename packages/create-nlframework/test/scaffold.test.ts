import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_TARGET,
  helpText,
  nextSteps,
  parseArgs,
  promptForOptions,
  runCli,
  scaffold,
  suggestProjectName,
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
    expect(parseArgs([])).toEqual({
      target: DEFAULT_TARGET,
      template: "js",
      targetProvided: false,
      templateProvided: false,
      name: undefined,
      yes: false,
      help: false,
      version: false,
    });
  });

  it("记录显式参数并接受 --name 与 --yes", () => {
    const options = parseArgs(["my-app", "--template=ts", "--name", "my-pkg", "--yes"]);
    expect(options.targetProvided).toBe(true);
    expect(options.templateProvided).toBe(true);
    expect(options.template).toBe("ts");
    expect(options.name).toBe("my-pkg");
    expect(options.yes).toBe(true);
    expect(parseArgs(["--name=@me/app"]).name).toBe("@me/app");
    expect(() => parseArgs(["--name"])).toThrow(/--name 需要一个值/);
    expect(() => parseArgs(["--name", "BadName"])).toThrow(/不能作为 npm 包名/);
  });

  it("传给模板的 --template 与默认值区分得开", () => {
    expect(parseArgs(["my-app"]).templateProvided).toBe(false);
    expect(parseArgs(["my-app", "--template", "js"]).templateProvided).toBe(true);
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

describe("suggestProjectName", () => {
  it("小写化并去掉非法字符；空结果用默认目录名", () => {
    expect(suggestProjectName("NLFramework-web")).toBe("nlframework-web");
    expect(suggestProjectName("My App!")).toBe("my-app");
    expect(suggestProjectName("___")).toBe(DEFAULT_TARGET);
  });

  it("大量连字符不会触发多项式回溯，裁剪结果仍按 214 截断", () => {
    const result = suggestProjectName("a" + "-".repeat(30000) + "b");
    expect(result).toHaveLength(214);
    expect(result.startsWith("a")).toBe(true);
    expect(result.endsWith("-")).toBe(true);
  });
});

describe("scaffold", () => {
  it("--name 允许不合法目录名也能生成，占位符用显式包名", () => {
    const cwd = tempDir();
    const result = scaffold({ cwd, target: "NLFramework-web", template: "js", name: "nlframework-web" });
    expect(result.name).toBe("nlframework-web");
    const generatedPkg = JSON.parse(readFileSync(join(result.directory, "package.json"), "utf8"));
    expect(generatedPkg.name).toBe("nlframework-web");
    expect(readFileSync(join(result.directory, "index.html"), "utf8")).toContain(
      "<title>nlframework-web</title>",
    );
  });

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
    expect(Object.keys(generatedPkg.dependencies)).toEqual(["@hanyang06/nlframework"]);
    expect(generatedPkg.dependencies["@hanyang06/nlframework"]).toBe(VERSION);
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

describe("promptForOptions", () => {
  it("缺省时依次问目录与模板", async () => {
    const answers = ["my-app", "2"];
    const questions: string[] = [];
    const resolved = await promptForOptions(parseArgs([]), async (question) => {
      questions.push(question);
      return answers.shift() ?? "";
    });
    expect(resolved).toEqual({ target: "my-app", template: "ts", name: undefined });
    expect(questions.length).toBe(2);
  });

  it("已经给目录与模板时不再提问", async () => {
    const resolved = await promptForOptions(parseArgs(["my-app", "--template", "ts"]), async () => {
      throw new Error("不该提问");
    });
    expect(resolved).toEqual({ target: "my-app", template: "ts", name: undefined });
  });

  it("目录名不合法时问包名，回车用建议", async () => {
    const prompts: string[] = [];
    const resolved = await promptForOptions(
      parseArgs(["NLFramework-web", "--template", "js"]),
      async (question) => {
        prompts.push(question);
        return "";
      },
    );
    expect(resolved.name).toBe("nlframework-web");
    expect(prompts[0]).toContain("nlframework-web");
  });

  it("模板回答不合法会报错", async () => {
    await expect(
      promptForOptions(parseArgs([]), async (question) =>
        question.startsWith("项目目录") ? "my-app" : "vue",
      ),
    ).rejects.toThrow(/模板只能选/);
  });
});

describe("runCli", () => {
  it("--help / --version 返回 0 并输出", async () => {
    const out: string[] = [];
    expect(await runCli(["--help"], { log: (line) => out.push(line) })).toBe(0);
    expect(out.join("\n")).toContain("npm create nlframework@latest");
    const versionOut: string[] = [];
    expect(await runCli(["--version"], { log: (line) => versionOut.push(line) })).toBe(0);
    expect(versionOut).toEqual([VERSION]);
  });

  it("非交互传参直接生成", async () => {
    const cwd = tempDir();
    const out: string[] = [];
    const code = await runCli(["cli-app", "--template", "ts"], { cwd, log: (line) => out.push(line) });
    expect(code).toBe(0);
    const pkg = JSON.parse(readFileSync(join(cwd, "cli-app", "package.json"), "utf8"));
    expect(pkg.name).toBe("cli-app");
    expect(out.join("\n")).toContain("已创建 cli-app");
    expect(existsSync(join(cwd, "cli-app", "src", "main.ts"))).toBe(true);
  });

  it("TTY 下未给目录与模板时走提问", async () => {
    const cwd = tempDir();
    const answers = ["asked-app", "ts"];
    const code = await runCli([], {
      cwd,
      isTTY: true,
      ask: async () => answers.shift() ?? "",
      log: () => {},
    });
    expect(code).toBe(0);
    const pkg = JSON.parse(readFileSync(join(cwd, "asked-app", "package.json"), "utf8"));
    expect(pkg.name).toBe("asked-app");
    expect(existsSync(join(cwd, "asked-app", "src", "main.ts"))).toBe(true);
  });

  it("--yes 在 TTY 下也不提问", async () => {
    const cwd = tempDir();
    let asked = false;
    const code = await runCli(["--yes", "yes-app"], {
      cwd,
      isTTY: true,
      ask: async () => {
        asked = true;
        return "";
      },
      log: () => {},
    });
    expect(code).toBe(0);
    expect(asked).toBe(false);
    expect(existsSync(join(cwd, "yes-app", "index.html"))).toBe(true);
  });

  it("错误返回 1 并打印原因", async () => {
    const errors: string[] = [];
    const code = await runCli(["BadName"], {
      cwd: tempDir(),
      error: (line) => errors.push(line),
      log: () => {},
    });
    expect(code).toBe(1);
    expect(errors.join("\n")).toContain("不能作为 npm 包名");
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
