import { DomHost, Engine } from "../../packages/engine/dist/index.js";
import { basicKinds } from "../../packages/components-basic/dist/index.js";
import { buildDocument } from "./page.mjs";

const container = document.getElementById("app");
if (container) {
  // 普通 install：清掉服务端 DOM，再按同一棵树重建。这里不是 hydration。
  const engine = new Engine({ host: new DomHost(), container, kinds: basicKinds });
  engine.install(buildDocument());
  window.__ssrBooted = true;
}
