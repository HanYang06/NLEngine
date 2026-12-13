import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const errors = [];

const rootTsconfig = JSON.parse(readFileSync(join(ROOT, "tsconfig.json"), "utf8"));
const references = new Set(
  (rootTsconfig.references ?? []).map((r) => r.path.replace(/^\.\//, "").replace(/\\/g, "/")),
);

const dirs = readdirSync(join(ROOT, "packages"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(ROOT, "packages", entry.name, "package.json")))
  .map((entry) => entry.name);

const packages = new Map();
for (const dir of dirs) {
  const file = join(ROOT, "packages", dir, "package.json");
  packages.set(dir, JSON.parse(readFileSync(file, "utf8")));
}

for (const [dir, pkg] of packages) {
  if (pkg.private !== true) errors.push(dir + " 必须 private: true");
  if (!String(pkg.name ?? "").startsWith("@nl/")) errors.push(dir + " 的 name 必须是 @nl/*");
  if (!existsSync(join(ROOT, "packages", dir, "tsconfig.json"))) errors.push(dir + " 缺少 tsconfig.json");
  if (!existsSync(join(ROOT, "packages", dir, "src", "index.ts"))) errors.push(dir + " 缺少 src/index.ts");
  if (!references.has("packages/" + dir)) errors.push("tsconfig.json 的 references 漏了 packages/" + dir);

  for (const [name, version] of Object.entries(pkg.dependencies ?? {})) {
    if (!name.startsWith("@nl/")) continue;
    const target = [...packages.values()].find((p) => p.name === name);
    if (!target) {
      errors.push(dir + " 依赖了未知内部包 " + name);
    } else if (target.version !== version) {
      errors.push(dir + " 依赖 " + name + " 的版本 " + version + " 与包版本 " + target.version + " 不一致");
    }
  }

  for (const target of [pkg.main, pkg.types]) {
    if (target && !existsSync(join(ROOT, "packages", dir, target)))
      errors.push(dir + " 的 " + target + " 不存在（先构建）");
  }

  const walkExports = (value, path) => {
    if (typeof value === "string") {
      if (!existsSync(join(ROOT, "packages", dir, value)))
        errors.push(dir + " 的 exports" + path + " 指向不存在的 " + value);
      return;
    }
    if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) walkExports(child, path + "." + key);
    }
  };
  walkExports(pkg.exports, "");
}

const names = new Map();
for (const [dir, pkg] of packages) {
  const other = names.get(pkg.name);
  if (other) errors.push("包名重复：" + pkg.name + "（" + other + " / " + dir + "）");
  names.set(pkg.name, dir);
}

if (errors.length > 0) {
  console.error("包检查 FAIL");
  for (const error of errors) console.error("  - " + error);
  process.exit(1);
}
console.log("包检查 PASS（" + packages.size + " 个包）");
