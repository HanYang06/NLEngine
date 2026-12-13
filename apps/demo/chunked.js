import { Engine, DomHost } from "../../packages/engine/dist/index.js";
import { Sdk } from "../../packages/sdk-ts/dist/index.js";

/**
 * 分块装载的端到端：同一棵大树，一次装 vs 分块装，DOM 与节点数必须逐节点一致，
 * 并且分块那条路中途真的让出了主线程。
 */

const COUNT = 1500;
const status = document.getElementById("status");
const sdk = new Sdk();
const children = Array.from({ length: COUNT }, (_, i) => sdk.text({ text: "节点 " + i }));
const doc = sdk.document(sdk.column({ layout: children }));

const syncEngine = new Engine({
  host: new DomHost(),
  container: document.getElementById("box-a"),
});
const chunkedEngine = new Engine({
  host: new DomHost(),
  container: document.getElementById("box-b"),
});

const idsOf = (root) => [...root.querySelectorAll("[data-nl-id]")].map((el) => el.getAttribute("data-nl-id"));

syncEngine.install(doc);

let yields = 0;
await chunkedEngine.installChunked(doc, {
  chunkSize: 100,
  schedule: () =>
    new Promise((resolve) => {
      yields++;
      setTimeout(resolve, 0);
    }),
});

const syncIds = idsOf(document.getElementById("box-a"));
const chunkedIds = idsOf(document.getElementById("box-b"));
const sameOrder = syncIds.length === chunkedIds.length && syncIds.every((id, i) => id === chunkedIds[i]);
const sameNodes = syncEngine.store.nodes.size === chunkedEngine.store.nodes.size;
const ok = sameOrder && sameNodes && syncIds.length === COUNT + 1 && yields > 0;

window.__chunkedResult = {
  ok,
  yields,
  sync: syncIds.length,
  chunked: chunkedIds.length,
  nodes: syncEngine.store.nodes.size,
};
status.textContent =
  (ok ? "PASS" : "FAIL") +
  " 一次装载 " +
  syncIds.length +
  " 个元素，分块装载 " +
  chunkedIds.length +
  " 个；节点 " +
  syncEngine.store.nodes.size +
  "；让出主线程 " +
  yields +
  " 次";
