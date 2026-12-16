import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { validateTreeDocument } from "../packages/engine/dist/index.js";
import { basicKinds } from "../packages/components-basic/dist/index.js";
import { buildStaticTree, serializeTreeDocument } from "../packages/nlframework/dist/build.js";
import { definePage } from "../apps/static-tree/page.mjs";
import { gotoRetry, openPage, runScript, withServer, waitUntil } from "./e2e.mjs";

await runScript("static-tree", async ({ browser, check }) => {
  execFileSync(process.execPath, ["apps/static-tree/build.mjs"], { encoding: "utf8" });
  const raw = readFileSync("apps/static-tree/dist/tree.json", "utf8");
  const tree = JSON.parse(raw);
  const issues = validateTreeDocument(tree, { kinds: basicKinds });
  check(
    "构建产物 dist/tree.json 是合法 TreeDocument",
    tree.schema === "nlframework.tree/1" &&
      tree.version === 1 &&
      /^[0-9a-f]{16}$/.test(tree.root.id) &&
      issues.length === 0,
    JSON.stringify({ schema: tree.schema, version: tree.version, rootId: tree.root.id, issues }),
  );
  const again = buildStaticTree(definePage, { kinds: basicKinds });
  check(
    "同一 builder 再次构建得到逐字节相同的稳定 JSON",
    serializeTreeDocument(again, { pretty: true }) === raw,
    "root=" + again.root.id,
  );
  let badFailed = false;
  let badOut = "";
  try {
    execFileSync(process.execPath, ["apps/static-tree/bad-build.mjs"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    badFailed = error && typeof error === "object" && error.status === 1;
    badOut = String(error.stderr ?? "") + String(error.stdout ?? "");
  }
  check(
    "坏树让构建失败并指出非法 order",
    badFailed && badOut.includes("order 必须是非负整数"),
    badOut.trim().slice(0, 400),
  );

  await withServer("tools/serve.mjs", async ({ base }) => {
    const { page, errors } = await openPage(browser, { width: 1100, height: 800 });
    await gotoRetry(page, base + "/apps/static-tree/index.html");
    const loaded = await waitUntil(page, () => window.__staticTreeLoaded === true, "静态 tree 浏览器加载");
    const heading = await page.getByRole("heading", { level: 1 }).textContent();
    const body = await page.locator("#app").innerText();
    const nodes = await page.locator("#app [data-nl-id]").count();
    check(
      "构建产物被浏览器里的 Engine.install 成功加载",
      loaded &&
        heading?.trim() === "构建期就算好结构，运行时只装载。" &&
        body.includes("dist/tree.json") &&
        body.includes("结构确定") &&
        nodes > 5,
      JSON.stringify({ heading, nodes }),
    );
    check("浏览器加载静态 tree 无 JS 报错", errors.length === 0, errors.join(" | "));
  });
});
