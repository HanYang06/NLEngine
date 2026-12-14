import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const VERSION = "0.1.0-alpha";
export const TEMPLATES = ["js", "ts"] as const;
export type Template = (typeof TEMPLATES)[number];
export const DEFAULT_TARGET = "nlframework-app";

export interface CliOptions {
  target: string;
  template: Template;
  help: boolean;
  version: boolean;
}

export interface ScaffoldOptions {
  cwd?: string;
  target: string;
  template: Template;
}

export interface ScaffoldResult {
  directory: string;
  name: string;
  template: Template;
  files: string[];
}

export function isTemplate(value: string): value is Template {
  return (TEMPLATES as readonly string[]).includes(value);
}

function usageError(message: string): never {
  throw new Error(message);
}

export function parseArgs(argv: readonly string[]): CliOptions {
  let target: string | undefined;
  let template = "js";
  let help = false;
  let version = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    if (arg === "--help" || arg === "-h") {
      help = true;
      continue;
    }
    if (arg === "--version" || arg === "-v") {
      version = true;
      continue;
    }
    if (arg === "--template") {
      const value = argv[i + 1];
      if (!value) usageError("--template 需要一个值");
      template = value;
      i += 1;
      continue;
    }
    if (arg.startsWith("--template=")) {
      template = arg.slice("--template=".length);
      continue;
    }
    if (arg.startsWith("-")) usageError("未知选项：" + arg);
    if (target !== undefined) usageError("只能指定一个目标目录");
    target = arg;
  }

  if (!help && !version && !isTemplate(template)) {
    usageError("不支持的模板：" + template + "；可选：" + TEMPLATES.join(" / "));
  }
  return {
    target: target ?? DEFAULT_TARGET,
    template: isTemplate(template) ? template : "js",
    help,
    version,
  };
}

export function validateProjectName(name: string): void {
  if (name.length === 0 || name.length > 214) {
    usageError("目录名要能作为 npm 包名（1–214 个字符）：换一个新目录");
  }
  if (!/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(name)) {
    usageError('目录名 "' + name + '" 不能作为 npm 包名：请用全小写字母、数字、- 或 _，或换一个新目录');
  }
}

/** 模板里的相对路径，统一用 /。 */
function walkFiles(dir: string, base = dir): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
    else out.push(relative(base, full).replace(/\\/g, "/"));
  }
  return out.sort();
}

const TEXT_EXTENSIONS = new Set([".json", ".md", ".html", ".js", ".css", ".ts", ".txt", ".svg"]);

export function scaffold(options: ScaffoldOptions): ScaffoldResult {
  if (!isTemplate(options.template)) {
    usageError("不支持的模板：" + options.template + "；可选：" + TEMPLATES.join(" / "));
  }
  const cwd = options.cwd ?? process.cwd();
  const directory = resolve(cwd, options.target);
  const name = basename(directory);
  validateProjectName(name);

  if (existsSync(directory)) {
    if (!statSync(directory).isDirectory()) {
      usageError("目标已存在且不是目录：" + directory);
    }
    if (readdirSync(directory).length > 0) {
      usageError("目标目录不是空的：" + directory + "（不会覆盖已有文件）");
    }
  }

  const templateDir = fileURLToPath(new URL("../templates/" + options.template, import.meta.url));
  if (!existsSync(templateDir)) usageError("模板目录不存在：" + templateDir);

  mkdirSync(directory, { recursive: true });
  cpSync(templateDir, directory, { recursive: true });

  // 模板里的 _gitignore 在生成后改名为 .gitignore（npm 打包会丢/改 .gitignore）。
  for (const rel of walkFiles(directory)) {
    if (basename(rel) === "_gitignore") {
      renameSync(join(directory, rel), join(directory, rel.replace(/_gitignore$/, ".gitignore")));
    }
  }

  // 替换 __PROJECT_NAME__ 占位符；只处理文本文件。
  for (const rel of walkFiles(directory)) {
    const ext = rel.slice(rel.lastIndexOf("."));
    if (!TEXT_EXTENSIONS.has(ext)) continue;
    const file = join(directory, rel);
    const before = readFileSync(file, "utf8");
    const after = before.replaceAll("__PROJECT_NAME__", name);
    if (after !== before) writeFileSync(file, after);
  }

  return { directory, name, template: options.template, files: walkFiles(directory) };
}

export function nextSteps(directory: string, cwd = process.cwd()): string[] {
  const rel = relative(cwd, directory).replace(/\\/g, "/");
  const steps: string[] = [];
  if (rel && rel !== ".") steps.push("cd " + (rel.includes(" ") ? '"' + rel + '"' : rel));
  steps.push("npm install", "npm run dev");
  return steps;
}

export function helpText(): string {
  return [
    "create-nlframework " + VERSION,
    "",
    "用法：npm create nlframework@latest [目录] [选项]",
    "",
    "目录默认 " + DEFAULT_TARGET + "；目录必须为空或不存在。",
    "",
    "选项：",
    "  --template <名称>  模板：js | ts（默认 js）",
    "  --help, -h         显示帮助",
    "  --version, -v      显示版本",
    "",
    "模板：",
    "  js    Vite + 原生 JavaScript",
    "  ts    Vite + TypeScript",
  ].join("\n");
}
