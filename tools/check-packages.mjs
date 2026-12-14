import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * 发布包门禁：清单字段、打包内容、内部依赖版本一致。
 * 只读文件系统，不发布、不访问网络。
 */
export function checkPackages(root) {
  const errors = [];

  const rootTsconfig = JSON.parse(readFileSync(join(root, "tsconfig.json"), "utf8"));
  const references = new Set(
    (rootTsconfig.references ?? []).map((r) => r.path.replace(/^\.\//, "").replace(/\\/g, "/")),
  );

  const dirs = readdirSync(join(root, "packages"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(root, "packages", entry.name, "package.json")))
    .map((entry) => entry.name);

  const packages = new Map();
  for (const dir of dirs) {
    const file = join(root, "packages", dir, "package.json");
    packages.set(dir, JSON.parse(readFileSync(file, "utf8")));
  }

  const versions = new Set([...packages.values()].map((pkg) => pkg.version));
  if (versions.size > 1) errors.push("workspace 包版本必须一致（lockstep）：" + [...versions].join(" / "));

  for (const [dir, pkg] of packages) {
    if (pkg.private === true) errors.push(dir + " 仍是 private，发布包不能 private: true");
    if (!pkg.name) errors.push(dir + " 缺少 name");
    if (pkg.license !== "MIT") errors.push(dir + " 的 license 必须是 MIT");
    if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(String(pkg.version ?? "")))
      errors.push(dir + " 的 version 不是合法 semver：" + String(pkg.version));
    if (!Array.isArray(pkg.files) || !pkg.files.includes("dist"))
      errors.push(dir + " 的 files 必须包含 dist（否则 dist 会被 .gitignore 排除出 tarball）");
    for (const required of ["README.md", "LICENSE"]) {
      if (!existsSync(join(root, "packages", dir, required)))
        errors.push(dir + " 缺少 " + required + "（npm 包页与许可声明需要它）");
    }
    if (pkg.repository?.directory !== "packages/" + dir)
      errors.push(dir + " 的 repository.directory 应为 packages/" + dir);
    if (!pkg.exports || !pkg.exports["."]) errors.push(dir + ' 缺少 exports["."]');
    if (!existsSync(join(root, "packages", dir, "tsconfig.json"))) errors.push(dir + " 缺少 tsconfig.json");
    if (!existsSync(join(root, "packages", dir, "src", "index.ts"))) errors.push(dir + " 缺少 src/index.ts");
    if (!references.has("packages/" + dir)) errors.push("tsconfig.json 的 references 漏了 packages/" + dir);

    for (const [name, version] of Object.entries(pkg.dependencies ?? {})) {
      const target = [...packages.values()].find((p) => p.name === name);
      if (target) {
        if (target.version !== version)
          errors.push(
            dir + " 依赖 " + name + " 的版本 " + version + " 与包版本 " + target.version + " 不一致",
          );
      } else if (String(name).startsWith("@nlframework/")) {
        errors.push(dir + " 依赖了未知内部包 " + name);
      }
    }

    for (const target of [pkg.main, pkg.types]) {
      if (target && !existsSync(join(root, "packages", dir, target)))
        errors.push(dir + " 的 " + target + " 不存在（先构建）");
    }

    const walkExports = (value, path) => {
      if (typeof value === "string") {
        if (!existsSync(join(root, "packages", dir, value)))
          errors.push(dir + " 的 exports" + path + " 指向不存在的 " + value);
        return;
      }
      if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) walkExports(child, path + "." + key);
      }
    };
    walkExports(pkg.exports, "");

    const bins = typeof pkg.bin === "string" ? { [pkg.name]: pkg.bin } : (pkg.bin ?? {});
    for (const [binName, target] of Object.entries(bins)) {
      if (!existsSync(join(root, "packages", dir, String(target))))
        errors.push(dir + " 的 bin " + binName + " 指向不存在的 " + String(target));
    }
  }

  const names = new Map();
  for (const [dir, pkg] of packages) {
    const other = names.get(pkg.name);
    if (other) errors.push("包名重复：" + pkg.name + "（" + other + " / " + dir + "）");
    names.set(pkg.name, dir);
  }

  return { errors, count: packages.size };
}

function main() {
  const result = checkPackages(process.cwd());
  if (result.errors.length > 0) {
    console.error("包检查 FAIL");
    for (const error of result.errors) console.error("  - " + error);
    process.exit(1);
  }
  console.log("包检查 PASS（" + result.count + " 个包）");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
