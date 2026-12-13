import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export function checkThemes(root) {
  const DIR = join(root, "packages/theme/styles");
  const errors = [];
  const reports = [];

  const manifestPath = join(DIR, "tokens.json");
  if (!existsSync(manifestPath)) {
    errors.push("找不到 tokens.json");
    return { errors, reports };
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const expected = new Set(Object.keys(manifest.tokens ?? {}));
  if (expected.size === 0) {
    errors.push("tokens.json 没有 token");
    return { errors, reports };
  }

  const themesDir = join(DIR, "themes");
  if (!existsSync(themesDir)) {
    errors.push("没有主题目录");
    return { errors, reports };
  }
  const files = readdirSync(themesDir).filter((file) => file.endsWith(".css"));
  if (files.length === 0) {
    errors.push("没有主题文件");
    return { errors, reports };
  }

  for (const file of files) {
    const css = readFileSync(join(themesDir, file), "utf8");
    const names = [];
    for (const match of css.matchAll(/--([a-z0-9-]+)\s*:/g)) names.push("--" + match[1]);
    const seen = new Set();
    for (const name of names) {
      if (seen.has(name)) errors.push(file + " 重复定义：" + name);
      seen.add(name);
    }
    const missing = [...expected].filter((name) => !seen.has(name));
    const extra = [...seen].filter((name) => !expected.has(name));
    if (missing.length > 0) errors.push(file + " 缺少 token：" + missing.join(", "));
    if (extra.length > 0) errors.push(file + " 多出 token：" + extra.join(", "));
    if (missing.length === 0 && extra.length === 0)
      reports.push("OK " + file + "（" + seen.size + " 个 token）");
  }

  return { errors, reports };
}

function main() {
  const result = checkThemes(process.cwd());
  for (const report of result.reports) console.log(report);
  if (result.errors.length > 0) {
    for (const error of result.errors) console.error(error);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
