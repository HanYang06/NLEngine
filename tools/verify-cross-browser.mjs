import { spawnSync } from "node:child_process";

// 关键路径在 Firefox 与 WebKit 上重跑；Chromium 由常规 verify:* 覆盖。
const engines = ["firefox", "webkit"];
const suites = ["verify.mjs", "verify-foundation.mjs", "verify-notes.mjs", "verify-gallery.mjs"];

const failed = [];
for (const engine of engines) {
  for (const suite of suites) {
    console.log("\n=== " + engine + " · " + suite + " ===");
    const result = spawnSync(process.execPath, ["tools/" + suite], {
      stdio: "inherit",
      env: { ...process.env, NL_ENGINE: engine },
    });
    if (result.status !== 0) failed.push(engine + " · " + suite);
  }
}

console.log("\n" + (failed.length === 0 ? "ALL CROSS-BROWSER PASS" : failed.join(", ") + " FAILED"));
process.exit(failed.length === 0 ? 0 : 1);
