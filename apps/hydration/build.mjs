import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderToHtml } from "../../packages/nlframework/dist/ssr.js";
import { buildDocument } from "./page.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

export const TITLE = "页面已经在 DOM 里，再交给引擎｜NLFramework Hydration";

export function renderPage() {
  const body = renderToHtml(buildDocument());
  return [
    "<!doctype html>",
    '<html lang="zh">',
    "  <head>",
    '    <meta charset="utf-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
    "    <title>" + TITLE + "</title>",
    '    <link rel="stylesheet" href="/packages/theme/styles/themes/dark.css" />',
    '    <link rel="stylesheet" href="/packages/engine/styles/base.css" />',
    '    <link rel="stylesheet" href="/apps/hydration/styles.css" />',
    '    <script type="importmap">',
    '      { "imports": { "@hanyang06/engine": "/packages/engine/dist/index.js", "@hanyang06/protocol": "/packages/protocol/dist/index.js" } }',
    "    </script>",
    "  </head>",
    "  <body>",
    '    <div id="app">' + body + "</div>",
    '    <script type="module" src="/apps/hydration/client.js"></script>',
    "  </body>",
    "</html>",
    "",
  ].join("\n");
}

export function writePage() {
  const out = join(HERE, "dist", "index.html");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, renderPage(), "utf8");
  return out;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  console.log("wrote " + writePage());
}
