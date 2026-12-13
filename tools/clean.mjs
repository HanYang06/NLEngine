import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const removed = [];

function remove(path) {
  if (!existsSync(path)) return;
  rmSync(path, { recursive: true, force: true });
  removed.push(path.slice(ROOT.length + 1));
}

for (const entry of readdirSync(join(ROOT, "packages"), { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const pkg = join(ROOT, "packages", entry.name);
  remove(join(pkg, "dist"));
  for (const file of readdirSync(pkg)) {
    if (file.endsWith(".tsbuildinfo")) remove(join(pkg, file));
  }
}

for (const name of ["coverage", "test-results"]) remove(join(ROOT, name));
for (const file of readdirSync(ROOT)) {
  if (file.endsWith(".tsbuildinfo")) remove(join(ROOT, file));
}

console.log(removed.length === 0 ? "clean: 没有要删的东西" : "clean: " + removed.join(", "));
