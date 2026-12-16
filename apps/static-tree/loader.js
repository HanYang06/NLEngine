import { DomHost, Engine } from "../../packages/engine/dist/index.js";
import { basicKinds } from "../../packages/components-basic/dist/index.js";

const response = await fetch("./dist/tree.json");
if (!response.ok) throw new Error("加载静态 tree 失败：" + response.status);
const doc = await response.json();
const engine = new Engine({
  host: new DomHost(),
  container: document.getElementById("app"),
  kinds: basicKinds,
});
engine.install(doc);
window.__staticTreeLoaded = true;
