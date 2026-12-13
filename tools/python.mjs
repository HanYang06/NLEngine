import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** 本机装了 DSH 时，它带在 dsh-runtimes 里的 Python 也能直接用。 */
function runtimePythons() {
  const roots = [];
  if (process.env.DSH_HOME) roots.push(join(process.env.DSH_HOME, "dsh-runtimes"));
  roots.push(join(homedir(), ".dsh", "dsh-runtimes"));
  const found = [];
  for (const root of roots) {
    let entries;
    try {
      entries = readdirSync(root);
    } catch {
      continue;
    }
    for (const entry of entries) {
      const candidate = join(root, entry, "dependencies", "python", "python.exe");
      if (existsSync(candidate)) found.push(candidate);
    }
  }
  return found;
}

function versionOf(python) {
  try {
    return String(execFileSync(python, ["--version"], { encoding: "utf8" })).trim();
  } catch {
    return "";
  }
}

export function findPython() {
  const candidates = [process.env.NL_PYTHON, ...runtimePythons(), "python", "python3", "py"].filter(Boolean);
  for (const candidate of candidates) {
    if (candidate.includes("\\") || candidate.includes("/")) {
      if (!existsSync(candidate)) continue;
      const version = versionOf(candidate);
      if (version) return { path: candidate, version };
      continue;
    }
    const version = versionOf(candidate);
    if (version) return { path: candidate, version };
  }
  return null;
}

/** 统一检查 Python >= 3.10；找不到时给出人话并以 2 退出。 */
export function requirePython() {
  const found = findPython();
  if (!found) {
    console.error("找不到 Python（设置 NL_PYTHON）");
    process.exit(2);
  }
  const match = found.version.match(/(\d+)\.(\d+)/);
  if (!match || Number(match[1]) < 3 || (Number(match[1]) === 3 && Number(match[2]) < 10)) {
    console.error(
      "需要 Python >= 3.10，当前是 " + (found.version || "未知版本") + "（设置 NL_PYTHON 指定解释器）",
    );
    process.exit(2);
  }
  return found.path;
}
