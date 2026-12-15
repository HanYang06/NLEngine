import { execFileSync } from "node:child_process";

let status = "";
try {
  status = execFileSync(
    "git",
    [
      "status",
      "--porcelain",
      "--untracked-files=all",
      "--",
      ":(glob)packages/*/src/generated/**",
      "packages/sdk-py/src/nl_sdk/_builders.py",
      "schema/**",
    ],
    { encoding: "utf8" },
  ).trim();
} catch {
  console.error("生成物检查失败：无法执行 git");
  process.exit(1);
}

if (status) {
  console.error("生成物与提交不一致（生成后请提交这些文件）：");
  console.error(status);
  process.exit(1);
}

console.log("生成物检查 PASS");
