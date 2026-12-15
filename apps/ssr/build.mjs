import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { basicKinds } from "../../packages/components-basic/dist/index.js";
import { renderToHtml } from "../../packages/nlframework/dist/ssr.js";
import { buildDocument } from "./page.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

export const TITLE = "先让 HTML 有正文，再让脚本接管｜NLFramework SSR";
export const DESCRIPTION =
  "NLFramework 的 SSR 首屏示例：同一个 Engine 在服务端渲染 TreeDocument，不执行脚本也能读到正文。";

export function renderPage() {
  const body = renderToHtml(buildDocument(), { kinds: basicKinds });
  return [
    "<!doctype html>",
    '<html lang="zh">',
    "  <head>",
    '    <meta charset="utf-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1" />',
    "    <title>" + TITLE + "</title>",
    '    <meta name="description" content="' + DESCRIPTION + '" />',
    '    <link rel="stylesheet" href="/packages/theme/styles/themes/dark.css" />',
    '    <link rel="stylesheet" href="/packages/engine/styles/base.css" />',
    '    <link rel="stylesheet" href="/packages/components-basic/styles/basic.css" />',
    '    <link rel="stylesheet" href="/apps/ssr/styles.css" />',
    '    <script type="importmap">',
    '      { "imports": { "@hanyang06/engine": "/packages/engine/dist/index.js", "@hanyang06/protocol": "/packages/protocol/dist/index.js" } }',
    "    </script>",
    "  </head>",
    "  <body>",
    '    <div id="app">' + body + "</div>",
    '    <script type="module" src="/apps/ssr/client.js"></script>',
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
