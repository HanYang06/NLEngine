import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

/** 找到 npm-cli.js，用当前 node 直接跑，避免 Windows 上 .cmd 不能直接 spawn。 */
export function npmCliPath() {
  const candidates = [
    process.env.npm_execpath,
    join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js"),
    join(dirname(process.execPath), "..", "lib", "node_modules", "npm", "bin", "npm-cli.js"),
  ].filter(Boolean);
  const hit = candidates.find((p) => p.endsWith("npm-cli.js") && existsSync(p));
  if (!hit) throw new Error("找不到 npm-cli.js；请用 `npm run ...` 调用，或设置 npm_execpath");
  return hit;
}
