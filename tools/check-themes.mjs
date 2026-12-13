import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const DIR = "packages/theme/styles";
const manifest = JSON.parse(readFileSync(join(DIR, "tokens.json"), "utf8"));
const expected = new Set(Object.keys(manifest.tokens ?? {}));
if (expected.size === 0) {
  console.error("tokens.json 没有 token");
  process.exit(1);
}

const files = readdirSync(join(DIR, "themes")).filter((file) => file.endsWith(".css"));
if (files.length === 0) {
  console.error("没有主题文件");
  process.exit(1);
}

let failed = false;
for (const file of files) {
  const css = readFileSync(join(DIR, "themes", file), "utf8");
  const names = [];
  for (const match of css.matchAll(/--([a-z0-9-]+)\s*:/g)) names.push("--" + match[1]);
  const seen = new Set();
  for (const name of names) {
    if (seen.has(name)) {
      console.error(file + " 重复定义：" + name);
      failed = true;
    }
    seen.add(name);
  }
  const missing = [...expected].filter((name) => !seen.has(name));
  const extra = [...seen].filter((name) => !expected.has(name));
  if (missing.length > 0) {
    console.error(file + " 缺少 token：" + missing.join(", "));
    failed = true;
  }
  if (extra.length > 0) {
    console.error(file + " 多出 token：" + extra.join(", "));
    failed = true;
  }
  if (missing.length === 0 && extra.length === 0) {
    console.log("OK " + file + "（" + seen.size + " 个 token）");
  }
}

if (failed) process.exit(1);
