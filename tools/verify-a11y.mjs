import { resolve } from "node:path";
import { gotoRetry, openPage, runScript, startServer, waitUntil, withServer } from "./e2e.mjs";

const AXE = resolve("tools/vendor/axe.min.js");
const WCAG = ["wcag2a", "wcag2aa"];

async function audit(page) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async (tags) => {
    const result = await window.axe.run(document, { runOnly: { type: "tag", values: tags } });
    return result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => ({ target: n.target, html: n.html })),
    }));
  }, WCAG);
}

function report(check, label, violations, errors) {
  check(
    `${label}：axe WCAG 2 A/AA 0 违规`,
    violations.length === 0,
    JSON.stringify(violations).slice(0, 1800),
  );
  check(`${label}：审计期间无 JS 报错`, errors.length === 0, errors.join(" | "));
}

await runScript("a11y", async ({ browser, check }) => {
  await withServer("tools/serve.mjs", async ({ base }) => {
    const cases = [
      ["foundation", "/apps/foundation/", () => Boolean(window.__foundation)],
      ["demo", "/apps/demo/", () => (document.querySelector("#status")?.textContent ?? "").startsWith("v")],
      ["demo-chunked", "/apps/demo/chunked.html", () => window.__chunkedResult?.ok === true],
      ["notes", "/apps/notes/", () => document.querySelectorAll(".nl-item").length === 3],
      ["gallery", "/apps/gallery/", () => document.querySelectorAll(".gallery-cell").length > 0],
      ["responsive", "/apps/responsive/", () => document.querySelector("#status")?.dataset.bp === "lg"],
    ];
    for (const [label, path, ready] of cases) {
      const { page, errors } = await openPage(browser, { width: 1100, height: 800 });
      await gotoRetry(page, base + path);
      const readyOk = await waitUntil(page, ready, label + " ready");
      if (!readyOk) {
        check(`${label}：页面就绪`, false);
        await page.close();
        continue;
      }
      report(check, label, await audit(page), errors);
      await page.close();
    }
  });

  const server = await startServer("apps/remote/server.mjs");
  try {
    const { page, errors } = await openPage(browser, { width: 1000, height: 700 });
    await gotoRetry(page, server.base + "/", 60, 200);
    const readyOk = await waitUntil(
      page,
      () => document.querySelectorAll(".nl-item").length === 5,
      "remote ready",
    );
    if (readyOk) report(check, "remote", await audit(page), errors);
    else check("remote：页面就绪", false);
    await page.close();
  } finally {
    await server.stop();
  }
});
