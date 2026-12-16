---
name: nlframework-rules
description: NLFramework architecture invariants and boundary rules. Read before changing engine semantics, protocol or tree shapes, SDK responsibilities, component contracts, dependencies, or data flow—and before approving such a change in review. Use when a design seems to need an exception, a second store, direct DOM access, a new dependency, or a new tree/message field.
---

# NLFramework Architecture Rules

These are invariants, not style preferences. If a request seems to require breaking one, stop and make the design change explicit with the user. Do not add a local exception and explain why this one time is different.

## 1. One description, one output

- Keep exactly two representations: the serializable tree as description, and live DOM as output.
- Do not introduce HTML-string rendering, a vnode tree, compiled render functions, a template engine, or another intermediate UI representation. Each extra representation can disagree with the tree and needs a translation layer. Exception: the optional SSR adapter may serialize the DOM already rendered by the Engine at the response boundary (see docs/design/ssr.md); this is not a second rendering path.
- Keep one owner for each fact. The engine flattens the nested tree into `Store` records (`id → record`) on entry and keeps that as its only in-memory tree. The low-level SDK builds a tree and sends messages without keeping an evaluated copy; the experimental `Handle` / `Ui` layer owns a mutable handle tree by design. Do not add another copy in engine, kinds, or transport code.
- Data stays outside the engine. The engine expands bound data into nodes; it does not become an application store or state manager.

Why: the project exists to be a small tree runtime. A second representation or a second source of truth will drift, and the drift will be harder to debug than the original feature.

## 2. The Host is the only output boundary

- `Engine`, `Renderer`, and built-in kinds operate through the `Host` port in `packages/engine/src/host.ts`. `packages/engine/src/host-dom.ts` is the only engine source file allowed to touch `document`, `window`, `HTMLElement`, or browser globals.
- Add a capability to `Host` when core code needs a new browser operation. Implement it in `DomHost` and support it in the fake host for tests. Never reach into DOM from `engine.ts`, `render.ts`, or `kinds.ts`.
- Keep SDK code free of DOM and CSS. SDKs only describe structure, bindings, and messages; the engine evaluates data and updates DOM.
- Use the browser for typography, layout, input, focus primitives, scrolling, and accessibility primitives. Engine-side layout math or a second responsive engine breaks the boundary.
- Put the browser adapter and app wiring at the edge: `bindEvents(container, engine, host)`, `observeResize(container, engine)`, and `observeViewport(engine)` belong to the app composition, not to core rendering.

## 3. Identity and update semantics

- Node identity is `id`. Collection-item identity is the declared `key`, never the array index. Preserve element identity across patches, reorders, and page switches.
- Reconcile by moving existing elements (the renderer uses a longest increasing subsequence); do not clear a container and rebuild it to achieve a new order. Do not rebuild when only values change.
- `replace` keeps the target element when the kind is unchanged; rebuild only when the kind changes. `patch` of an unchanged value must not touch the output DOM.
- `order` decides sibling order. When it is missing or equal, the layout position is the stable fallback. Do not make output order depend on id sorting or map iteration luck.
- Prefer the cheapest correct update form: data → single node → local subtree → root tree. Use a more expensive form when the cheaper one cannot express the change correctly; do not guess or silently rebuild after an error.
- Collection expansion is keyed by data. For large datasets, map-shaped data gives per-item updates; windowed collections use `{ total, offset, items }` and fixed positive `itemHeight`. Do not declare map + window or variable-height windowing as supported.

## 4. Contracts have one source

- Component settings fields are declared in `schema/tree/kinds.json`. Generated engine and SDK tables are outputs of `npm run gen`; never edit `packages/*/src/generated/` by hand.
- A declared settings field must have behavior. A field outside the contract produces a fault with a useful message; never silently drop it. This applies to patches (`settings.xxx`) as well as install.
- Keep the core small. Built-in kinds are primitives needed to lay out and interact with a page. Composite, themed, or domain-specific kinds belong in `@nl/components-basic` or an app via `EngineOptions.kinds` / `defineKind`.
- When adding a component, update the schema, implementation, styles, generated artifacts, and tests together. When removing a capability, remove its dead field from schema/types as well as code and samples.
- Wire-format or shared type changes belong in `packages/protocol/src/index.ts` plus the schema/docs/tests that make the shape enforceable. Do not add a second hand-rolled copy of a message shape in one SDK.

## 5. Versioned messages and loud failure

- Keep the base/version handshake honest. When a message supplies `base`, the engine applies it only when that base matches the current version; on mismatch it emits `resync` with the current `expect` and records a `stale` fault without applying the message. SDK base accounting must not reuse a stale version for queued writes.
- Reject invalid operations explicitly. Unknown kinds, unknown settings, bad collection shapes, illegal moves, invalid pages, and runtime exceptions must reach `fault` / `onFault` with the specific code and context. Do not swallow errors or leave a tree half-applied as a normal outcome.
- Keep failures observable. `Engine.counters` tracks `messages`, `faults`, `resyncs`, and `byCode`; resync rate is `resyncs / messages`. Recovery may re-send a full tree, but it must never be silent or untestable.
- Geometry and viewport are side-channel reports: they do not advance the message version and do not count as messages. Do not mix them into mutation ordering.
- When touching page activation, remember that a page is a subtree at a position, not a URL route. The engine does not know routing or domain meaning. Parked pages keep their elements; only explicit eviction or deletion destroys them.

## 6. Dependency direction and restraint

- The engine runtime has zero third-party dependencies. Keep it that way. The browser and standard library are the first choice; then existing project tools; only then a new dependency with a clear gap and a removal story.
- Do not introduce React, Vue, Svelte, a virtual DOM library, or an external state manager. They would own the tree the engine is supposed to own.
- Respect the package direction: `protocol` defines shared types, `engine` depends on `protocol`, `components-basic` depends on `engine`, SDKs build on `protocol`, and apps compose packages. Core must never import an SDK or an app.
- Dev dependencies stay dev-only. Runtime code must not import a test runner, browser-driver package, generator, or type-only tool that is not shipped.

## 7. Docs are part of the contract

- `docs/status.md` is the only capability/evidence/gap table. `docs/backlog.md` is the only queue and acceptance ledger. `docs/README.md` indexes all topic docs. `README.md` stays a quickstart and repository map; it must not grow its own status list.
- Design rationale belongs in `docs/` with the limits and current status stated honestly. Do not present an unimplemented design draft as current behavior.
- If code and docs disagree about intended behavior, treat that as a bug to resolve in the same change. Do not quietly update only the code and leave the contract stale.
- Run the relevant tests or gates and record what was actually verified. A passing mental model is not evidence.

## Stop conditions

Ask before proceeding when a change would:

- add another UI representation, state owner, or data-evaluation layer;
- move DOM, routing, or domain logic into the engine core;
- change a tree or message shape, a public API contract, or core update semantics;
- add a runtime dependency or cross a package dependency boundary;
- weaken or bypass a test, coverage threshold, schema check, or generated-artifact check.

If you catch yourself writing why this case can be an exception, that is the signal to stop and fix the design or ask, not to add the exception.
