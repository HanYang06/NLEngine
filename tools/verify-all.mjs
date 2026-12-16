import { spawnSync } from "node:child_process";

const scripts = [
  "verify.mjs",
  "verify-remote.mjs",
  "verify-remote-sse.mjs",
  "verify-theme.mjs",
  "verify-notes.mjs",
  "verify-gallery.mjs",
  "verify-responsive.mjs",
  "verify-mobile.mjs",
  "verify-ssr.mjs",
  "verify-hydration.mjs",
  "verify-static-tree.mjs",
  "verify-a11y.mjs",
  "verify-foundation.mjs",
  "verify-enter-leave.mjs",
  "verify-composition.mjs",
  "verify-image.mjs",
  "verify-event-payload.mjs",
  "verify-py.mjs",
  "verify-cross-browser.mjs",
];
const failed = [];
for (const script of scripts) {
  if (script === "verify-py.mjs" && process.env.NL_SKIP_PY) {
    console.log("SKIP verify-py.mjs（NL_SKIP_PY）");
    continue;
  }
  console.log("\n=== " + script + " ===");
  const result = spawnSync(process.execPath, ["tools/" + script], { stdio: "inherit" });
  if (result.status !== 0) failed.push(script);
}

console.log("\n" + (failed.length === 0 ? "ALL SCRIPTS PASS" : failed.join(", ") + " FAILED"));
process.exit(failed.length === 0 ? 0 : 1);
