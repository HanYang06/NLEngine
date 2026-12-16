import { DomHost, Engine, bindEvents } from "../../packages/engine/dist/index.js";
import { buildDocument } from "./page.mjs";

const container = document.getElementById("app");
if (container) {
  const host = new DomHost();
  const faults = [];
  const state = {
    hydrated: false,
    faults,
    events: [],
    createdBefore: 0,
    createdAfter: 0,
    stats: { created: 0, patched: 0, removed: 0 },
  };
  window.__hydration = state;
  const engine = new Engine({
    host,
    container,
    onFault: (error) => faults.push({ name: error.name, message: error.message }),
    onEvent: (event) => {
      state.events.push(event.action);
      if (event.action === "action.hello") {
        engine.receive({ t: "data", patch: { status: { label: "按钮点击成功" } } });
      }
    },
  });
  let doc = buildDocument();
  if (location.search.includes("mismatch=1")) {
    const root = container.firstElementChild;
    root?.removeAttribute("data-kind");
  }
  state.createdBefore = host.created;
  state.hydrated = engine.hydrate(doc);
  state.createdAfter = host.created;
  state.stats = { ...engine.stats };
  bindEvents(container, engine, host);
  window.__hydrationReady = true;
}
