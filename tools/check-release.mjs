import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** 发布顺序：从被依赖到依赖方。 */
export const RELEASE_DIRS = [
  "protocol",
  "engine",
  "components-basic",
  "theme",
  "sdk-ts",
  "nlframework",
  "create-nlframework",
];

/**
 * tag 触发发布前的机械核对：tag 必须等于 v<version>，所有包 lockstep，
 * 模板依赖与脚手架 VERSION 也必须是同一个版本。
 */
export function checkRelease(root, tag) {
  const errors = [];
  const packages = [];
  for (const dir of RELEASE_DIRS) {
    try {
      const pkg = JSON.parse(readFileSync(join(root, "packages", dir, "package.json"), "utf8"));
      packages.push({ dir, name: pkg.name, version: pkg.version });
    } catch (error) {
      errors.push("读不到 packages/" + dir + "/package.json：" + String(error));
    }
  }

  const versions = [...new Set(packages.map((pkg) => pkg.version))];
  if (versions.length !== 1) errors.push("workspace 包版本不一致：" + versions.join(" / "));
  const version = String(versions[0] ?? "");
  if (versions.length === 1 && !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
    errors.push("version 不是合法 semver：" + version);
  }
  if (tag !== "v" + version) {
    errors.push("RELEASE_TAG 必须是 v" + version + "（现在：" + (tag || "未提供") + "）");
  }

  const expected = new Set(packages.map((pkg) => pkg.name).filter((name) => name.startsWith("@hanyang06/")));
  const aggregateName = "@hanyang06/nlframework";
  for (const template of ["js", "ts"]) {
    const file = join(root, "packages", "create-nlframework", "templates", template, "package.json");
    try {
      const deps = JSON.parse(readFileSync(file, "utf8")).dependencies ?? {};
      const pinned = Object.entries(deps).filter(([name]) => name.startsWith("@hanyang06/"));
      for (const [name, depVersion] of pinned) {
        if (!expected.has(name)) errors.push(template + " 模板有不认识的 @hanyang06 依赖：" + name);
        if (depVersion !== version)
          errors.push(template + " 模板的 " + name + " 版本是 " + depVersion + "，应为 " + version);
      }
      if (!pinned.some(([name]) => name === aggregateName))
        errors.push(template + " 模板缺少聚合依赖 " + aggregateName);
      const extra = pinned.map(([name]) => name).filter((name) => name !== aggregateName);
      if (extra.length > 0)
        errors.push(template + " 模板应只依赖聚合入口，不要再直接列：" + extra.join("、"));
    } catch (error) {
      errors.push("读不到 " + template + " 模板 package.json：" + String(error));
    }
  }

  try {
    const source = readFileSync(join(root, "packages", "create-nlframework", "src", "index.ts"), "utf8");
    const match = source.match(/export const VERSION = "([^"]+)"/);
    if (!match) errors.push("create-nlframework 的 src/index.ts 里没有 VERSION 常量");
    else if (match[1] !== version) {
      errors.push("create-nlframework 的 VERSION 是 " + match[1] + "，应为 " + version);
    }
  } catch (error) {
    errors.push("读不到 create-nlframework 的 src/index.ts：" + String(error));
  }

  return { errors, version };
}

function main() {
  const tag = process.argv[2] ?? process.env.RELEASE_TAG ?? "";
  const result = checkRelease(process.cwd(), tag);
  if (result.errors.length > 0) {
    console.error("发布版本检查 FAIL");
    for (const error of result.errors) console.error("  - " + error);
    process.exit(1);
  }
  console.log("发布版本检查 PASS：" + tag + "（" + result.version + "）");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
