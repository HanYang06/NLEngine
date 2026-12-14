import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const UPDATE = process.argv.includes("--update");

const PACKAGES = [
  { name: "@hanyang06/protocol", short: "protocol", dir: "packages/protocol" },
  { name: "@hanyang06/engine", short: "engine", dir: "packages/engine" },
  { name: "@hanyang06/components-basic", short: "components-basic", dir: "packages/components-basic" },
  { name: "@hanyang06/theme", short: "theme", dir: "packages/theme" },
  { name: "@hanyang06/sdk", short: "sdk", dir: "packages/sdk-ts" },
];

function exportsOf(dir) {
  const abs = join(ROOT, dir);
  const configPath = ts.findConfigFile(abs, ts.sys.fileExists, "tsconfig.json");
  if (!configPath) throw new Error(dir + " 找不到 tsconfig.json");
  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, abs);
  const entry = join(abs, "src", "index.ts");
  const options = {
    ...parsed.options,
    noEmit: true,
    composite: false,
    declaration: false,
    declarationMap: false,
    incremental: false,
  };
  delete options.tsBuildInfoFile;
  const program = ts.createProgram([entry], options);
  const source = program.getSourceFile(entry);
  if (!source) throw new Error(dir + " 找不到 src/index.ts");
  const checker = program.getTypeChecker();
  const moduleSymbol = checker.getSymbolAtLocation(source);
  if (!moduleSymbol) throw new Error(dir + " 不是模块");
  const seen = new Set();
  const rows = [];
  for (const symbol of checker.getExportsOfModule(moduleSymbol)) {
    const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    const name = target.getName();
    if (name === "default" || seen.has(name)) continue;
    seen.add(name);
    const kind = target.flags & ts.SymbolFlags.Value ? "value" : "type";
    rows.push(kind + " " + name);
  }
  return rows.sort();
}

const apiDir = join(ROOT, "api");
if (!existsSync(apiDir)) mkdirSync(apiDir);
const errors = [];
const referenceDir = join(ROOT, "docs", "reference");
const docs = readdirSync(referenceDir)
  .filter((name) => name.endsWith(".md"))
  .sort()
  .map((name) => readFileSync(join(referenceDir, name), "utf8"))
  .join("\n");

for (const pkg of PACKAGES) {
  let rows;
  try {
    rows = exportsOf(pkg.dir);
  } catch (error) {
    errors.push(pkg.name + "：" + error.message);
    continue;
  }
  const text = ["# " + pkg.name + " 的公共导出（tools/check-api.mjs 生成，不要手改）", ...rows, ""].join(
    "\n",
  );
  const file = join(apiDir, pkg.short + ".txt");
  if (UPDATE) {
    writeFileSync(file, text);
    console.log("updated api/" + pkg.short + ".txt");
  } else if (!existsSync(file)) {
    errors.push("缺少快照 api/" + pkg.short + ".txt（运行 npm run check:api -- --update）");
  } else {
    const saved = readFileSync(file, "utf8");
    if (saved !== text) {
      const before = new Set(saved.split(/\r?\n/).filter(Boolean));
      const after = new Set(text.split(/\r?\n/).filter(Boolean));
      const removed = [...before].filter((line) => !after.has(line));
      const added = [...after].filter((line) => !before.has(line));
      errors.push(
        pkg.name + " 公共导出漂移：删除 " + JSON.stringify(removed) + "，新增 " + JSON.stringify(added),
      );
    }
  }
  for (const row of rows) {
    if (!row.startsWith("value ")) continue;
    const name = row.slice("value ".length);
    if (!new RegExp("(?<![A-Za-z0-9_])" + name + "(?![A-Za-z0-9_])").test(docs)) {
      errors.push("docs/reference/ 没写公共导出：" + pkg.name + " " + name);
    }
  }
}

if (errors.length > 0) {
  console.error("API 检查 FAIL");
  for (const error of errors) console.error("  - " + error);
  process.exit(1);
}
console.log("API 检查 PASS（" + PACKAGES.length + " 个包）");
