import { spawnSync } from "node:child_process";
import { requirePython } from "./python.mjs";

const python = requirePython();
const result = spawnSync(
  python,
  ["-m", "unittest", "discover", "-s", "packages/sdk-py", "-p", "test_*.py", "-v"],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
