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

export const VERSION = "0.1.0-alpha.3";
export const TEMPLATES = ["js", "ts"] as const;
export type Template = (typeof TEMPLATES)[number];
export const DEFAULT_TARGET = "nlframework-app";

export interface CliOptions {
  target: string;
  template: Template;
  targetProvided: boolean;
  templateProvided: boolean;
  name: string | undefined;
  yes: boolean;
  help: boolean;
  version: boolean;
}

export interface PromptedOptions {
  target: string;
  template: Template;
  name: string | undefined;
}

export interface ScaffoldOptions {
  cwd?: string;
  target: string;
  template: Template;
  /** 目录名不能当 npm 包名时，用这个显式指定的 package.json name。 */
  name?: string;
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
  let templateProvided = false;
  let name: string | undefined;
  let yes = false;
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
    if (arg === "--yes" || arg === "-y") {
      yes = true;
      continue;
    }
    if (arg === "--template") {
      const value = argv[i + 1];
      if (!value) usageError("--template 需要一个值");
      template = value;
      templateProvided = true;
      i += 1;
      continue;
    }
    if (arg.startsWith("--template=")) {
      template = arg.slice("--template=".length);
      templateProvided = true;
      continue;
    }
    if (arg === "--name") {
      const value = argv[i + 1];
      if (!value) usageError("--name 需要一个值");
      name = value;
      i += 1;
      continue;
    }
    if (arg.startsWith("--name=")) {
      name = arg.slice("--name=".length);
      continue;
    }
    if (arg.startsWith("-")) usageError("未知选项：" + arg);
    if (target !== undefined) usageError("只能指定一个目标目录");
    target = arg;
  }

  if (!help && !version && !isTemplate(template)) {
    usageError("不支持的模板：" + template + "；可选：" + TEMPLATES.join(" / "));
  }
  if (!help && !version && name !== undefined) validateProjectName(name);
  return {
    target: target ?? DEFAULT_TARGET,
    template: isTemplate(template) ? template : "js",
    targetProvided: target !== undefined,
    templateProvided,
    name,
    yes,
    help,
    version,
  };
}

export function validateProjectName(name: string): void {
  if (name.length === 0 || name.length > 214) {
    usageError('包名 "' + name + '" 不能作为 npm 包名（1–214 个字符）');
  }
  if (!/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(name)) {
    usageError('包名 "' + name + '" 不能作为 npm 包名：请用全小写字母、数字、- 或 _');
  }
}

/** 目录名不能当 npm 包名时，给出一个能用的建议（小写、去掉非法字符）。 */
export function suggestProjectName(dirName: string): string {
  const lowered = dirName.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
  // 不用 ^[...]+|[...]+$ 的未锚定交替：大量连续 "-" 会让它二次回溯（CodeQL js/polynomial-redos）。
  let start = 0;
  let end = lowered.length;
  while (start < end && "._-".includes(lowered[start]!)) start++;
  while (end > start && "._-".includes(lowered[end - 1]!)) end--;
  const cleaned = lowered.slice(start, end).slice(0, 214);
  try {
    validateProjectName(cleaned);
    return cleaned;
  } catch {
    return DEFAULT_TARGET;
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
  const name = options.name ?? basename(directory);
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

/** 交互终端里补齐缺少的选择：项目目录、模板，以及目录名不能当包名时的包名。 */
export async function promptForOptions(
  options: CliOptions,
  ask: (question: string) => Promise<string>,
  cwd = process.cwd(),
): Promise<PromptedOptions> {
  let target = options.target;
  if (!options.targetProvided) {
    const answer = (await ask("项目目录（默认 " + DEFAULT_TARGET + "）：")).trim();
    if (answer) target = answer;
  }

  let template = options.template;
  if (!options.templateProvided) {
    const answer = (await ask("模板：1) js  2) ts（默认 1）：")).trim();
    const lowered = answer.toLowerCase();
    if (answer === "2" || lowered === "ts") template = "ts";
    else if (answer === "" || answer === "1" || lowered === "js") template = "js";
    else usageError("模板只能选 1（js）或 2（ts）");
  }

  let name = options.name;
  if (name === undefined) {
    const dirName = basename(resolve(cwd, target));
    try {
      validateProjectName(dirName);
    } catch {
      const suggestion = suggestProjectName(dirName);
      const answer = (
        await ask('包名（"' + dirName + '" 不能作为 npm 包名；回车使用 ' + suggestion + "）：")
      ).trim();
      name = answer || suggestion;
    }
  }
  if (name !== undefined) validateProjectName(name);
  return { target, template, name };
}

export function nextSteps(directory: string, cwd = process.cwd()): string[] {
  const rel = relative(cwd, directory).replace(/\\/g, "/");
  const steps: string[] = [];
  if (rel && rel !== ".") steps.push("cd " + (rel.includes(" ") ? '"' + rel + '"' : rel));
  steps.push("npm install", "npm run dev");
  return steps;
}

export interface RunCliOptions {
  cwd?: string;
  isTTY?: boolean;
  ask?: (question: string) => Promise<string>;
  log?: (line: string) => void;
  error?: (line: string) => void;
}

/** CLI 主体：可注入 cwd / TTY / 提问 / 输出，便于单测。返回进程退出码。 */
export async function runCli(argv: readonly string[], options: RunCliOptions = {}): Promise<number> {
  const log = options.log ?? ((line: string) => console.log(line));
  const error = options.error ?? ((line: string) => console.error(line));
  try {
    const parsed = parseArgs(argv);
    if (parsed.help) {
      log(helpText());
      return 0;
    }
    if (parsed.version) {
      log(VERSION);
      return 0;
    }
    let resolved: PromptedOptions = {
      target: parsed.target,
      template: parsed.template,
      name: parsed.name,
    };
    if (!parsed.yes && options.isTTY === true && options.ask) {
      resolved = await promptForOptions(parsed, options.ask, options.cwd);
    }
    const scaffoldOptions: ScaffoldOptions = { target: resolved.target, template: resolved.template };
    if (options.cwd !== undefined) scaffoldOptions.cwd = options.cwd;
    if (resolved.name !== undefined) scaffoldOptions.name = resolved.name;
    const result = scaffold(scaffoldOptions);
    log("");
    log("已创建 " + result.name + " → " + result.directory);
    log("模板：" + result.template + "（Vite）");
    log("");
    log("接下来：");
    for (const step of nextSteps(result.directory, options.cwd)) log("  " + step);
    log("");
    return 0;
  } catch (err) {
    error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

export function helpText(): string {
  return [
    "create-nlframework " + VERSION,
    "",
    "用法：npm create nlframework@latest [目录] [选项]",
    "",
    "在交互终端里直接运行（不带参数）会询问项目目录与模板；",
    "非交互环境（CI / 管道）或传 --yes 时不提问，使用默认值。",
    "",
    "目录默认 " + DEFAULT_TARGET + "；目录必须为空或不存在。",
    "",
    "选项：",
    "  --template <名称>  模板：js | ts（不给就在交互终端里问；非交互默认 js）",
    "  --name <包名>      指定 package.json 的 name；目录名不能当 npm 包名时用",
    "  --yes, -y          不提问，直接用传入参数与默认值",
    "  --help, -h         显示帮助",
    "  --version, -v      显示版本",
    "",
    "模板：",
    "  js    Vite + 原生 JavaScript",
    "  ts    Vite + TypeScript",
    "",
    "例子：",
    "  npm create nlframework@latest",
    "  npm create nlframework@latest my-app -- --template ts --name my-app",
  ].join("\n");
}
