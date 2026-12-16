import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { basicKinds } from "../../packages/components-basic/dist/index.js";
import { buildStaticTree, serializeTreeDocument } from "../../packages/nlframework/dist/build.js";
import { definePage } from "./page.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

export function writeStaticTree() {
  const doc = buildStaticTree(definePage, { kinds: basicKinds });
  const out = join(HERE, "dist", "tree.json");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, serializeTreeDocument(doc, { pretty: true }), "utf8");
  return out;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  console.log("wrote " + writeStaticTree());
}
