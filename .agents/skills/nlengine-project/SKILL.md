---
name: nlengine-project
description: Operating manual for work in the NLEngine repository. Read this at the start of any non-trivial task—engine, protocol, SDK, kinds, apps, tools, tests, or docs—to find the right files, respect project boundaries, and choose the verification path. Also read before adding a component or changing shared contracts, scripts, or agent guidance.
---

# NLEngine Project Guide

This is an operating manual, not a second architecture spec. Use `docs/` for current behavior and this skill for how to change it without creating another source of truth.

## Read before you edit

1. Read `docs/README.md` for the document map.
2. Read `docs/status.md` for current capabilities, evidence, and gaps, and `docs/backlog.md` for the queue. Pick one backlog item and read its acceptance criteria.
3. Read the relevant topic doc and the matching skill: [rules](../nlengine-rules/SKILL.md), [DOM](../nlengine-dom/SKILL.md), [testing](../nlengine-test/SKILL.md), [notes](../nlengine-note/SKILL.md), or [git](../nlengine-git/SKILL.md).
4. Check `git status --short` and the current source files. Do not rely on memory from an earlier session.

Before editing, be able to state: what behavior changes, why, how it will be verified, and what is out of scope.

## Working model

- A serializable tree goes in; DOM comes out. `Engine` validates and builds the flat store, `Renderer` creates, patches, and reorders through `Host`, and `DomHost` is the browser implementation of that port.
- Page switching swaps independent page subtrees at positions in a skeleton tree. Parked pages are detached, not destroyed, and are restored with focus and declared scroll state.
- The SDKs build trees and messages. They do not evaluate data and never touch DOM. The TypeScript `Handle` / `Ui` / `App` / `Router` layer is experimental convenience, not a second update model.
- The browser owns typography, layout, input, focus primitives, scrolling, and accessibility primitives. The engine reports geometry/viewport and moves nodes; do not reimplement browser features in the engine.
- Files under `packages/*/src/generated/` are outputs of `npm run gen`, driven by `schema/tree/kinds.json`. Never hand-edit them.

## Where work belongs

| If the change is about... | Put it in... | Also check or update... |
| --- | --- | --- |
| Tree or message types | `packages/protocol/src/index.ts` | Schema/wire format, engine receive/dispatch, SDK send/receive, API docs and snapshots, tests on both sides. |
| Engine semantics: updates, store, renderer, collections, paging | `packages/engine/src/` | Behavior tests in `packages/engine/test/` using `FakeHost`; topic docs under `docs/`. |
| Browser behavior: events, focus, IME, geometry, viewport, modal | `packages/engine/src/host-dom.ts` and `packages/engine/src/host.ts` | FakeHost support, core tests, and real-browser coverage under `tools/verify*.mjs`. |
| A built-in kind | `schema/tree/kinds.json`, then `packages/engine/src/kinds.ts` and `packages/engine/styles/base.css` | Run `npm run gen`; add registry/behavior tests and docs. Follow `docs/kinds.md` as the checklist. |
| A basic or domain-specific kind | `packages/components-basic/` or the consuming app via `defineKind` | Keep it out of the engine core unless it is a primitive. Do not duplicate a contract already in `kinds.json`. |
| TypeScript SDK | `packages/sdk-ts/src/` | Tests in `packages/sdk-ts/test/`; public exports affect `api/*.txt` and `docs/api.md`. |
| Python SDK | `packages/sdk-py/` | Keep promised cross-language rules aligned; verify with `npm run test:py` and `npm run verify:py` when relevant. |
| Demos and examples | `apps/*` | The target `tools/verify*.mjs`; update README if a new `verify:*` script appears. |
| Tooling and gates | `tools/`, `package.json`, `.github/workflows/ci.yml` | Negative tests under `tools/test/`; do not loosen a gate without a failing fixture and a clear reason. |
| Docs, status, design rationale | `docs/*` | Register every new `docs/*.md` in `docs/README.md`. Keep status and backlog in their single homes. |

TypeScript SDK public exports are snapshot-checked. When they change, update `docs/api.md` for every new public value and run `npm run check:api -- --update`, then review the snapshot diff.

## Change recipes

### Fix a behavior bug

1. Reproduce it at the lowest layer that can fail for the right reason. Engine semantics normally belong in `packages/engine/test/` with `FakeHost`.
2. Make the regression test fail before the fix.
3. Fix the smallest responsible path. Do not change an existing assertion unless the test premise itself is wrong; if so, explain why.
4. Run the focused test, then the relevant full gate, then update status/backlog.

### Add or change a component

For a core kind, follow `docs/kinds.md`: declare fields in `schema/tree/kinds.json`, implement `create` / `update` through `Host` in `packages/engine/src/kinds.ts`, add styles in `packages/engine/styles/base.css`, run `npm run gen`, and cover registry correspondence plus behavior. For an optional or business kind, use `defineKind` and pass it through `EngineOptions.kinds`; ship its own CSS and namespaced classes.

If a settings field is declared, it must have behavior. Do not add a field that is accepted but silently ignored. A settings field outside the contract must produce a settings fault.

### Add a Host capability

Extend the `Host` interface in `packages/engine/src/host.ts`, implement it in `DomHost`, and teach `FakeHost` the minimum needed for core tests. Keep browser-specific logic behind the port. Add real-browser assertions for behavior that only exists in a browser. A missing browser capability must not be reached around from `engine.ts`, `render.ts`, or `kinds.ts`.

### Change the protocol or SDK surface

Update the shared types, engine handling and validation, SDK send/receive behavior, and tests together. Keep `base` accounting and resync handling intact. Update `docs/api.md` and the API snapshot when the public surface changes. Treat side-channel data such as geometry and viewport according to the existing protocol: they do not advance the version.

### Change a dependency or tool

Read `docs/tech-stack.md` first. Prefer the browser, platform, or Node capability; then an existing project tool; only then a new dependency with a concrete gap and a removal story. Engine runtime dependencies stay at zero. Confirm dev-only dependencies do not enter runtime imports, and keep installs reproducible.

## Commands while iterating

- Focused unit test: `npm test -- packages/engine/test/engine.test.ts` (replace with the relevant test file).
- Generate contracts: `npm run gen`. Build packages: `npm run build`.
- Full local gate: `npm run check`. Clean reproduction: `npm run check:ci`.
- Targeted browser acceptance after building: `npm run verify:notes`, `npm run verify:responsive`, or the script for the changed area; `npm run verify:all` runs the full set.
- Docs and metadata gates: `npm run check:docs`, `npm run check:api`, `npm run check:packages`, `npm run check:themes`.

`npm test` reads package sources through Vitest aliases and does not need `dist/`. `apps/*` and every `verify*` script read built output, so build first. Browser scripts use a real local Edge/Chrome or `NL_BROWSER`; a missing browser exits with code 2.

## Delivery standards

- Run what you claim. Prefer the full `npm run check`, plus the relevant real-browser check for browser-visible work. If the environment lacks a browser or Python, report the gap instead of asserting success.
- Keep the change tied to one backlog item. Update `docs/status.md` evidence and gaps, then close or annotate the backlog row according to its acceptance criteria.
- Report: behavior changed, why, actual commands and results, what was not verified, and remaining risk or next step.
- Do not commit unless asked. When committing, follow [nlengine-git](../nlengine-git/SKILL.md).

## When to update this skill

- Directory structure, public entry points, commands, or gate commands change.
- The same correction is needed twice.
- A new state, evidence, or dependency convention is introduced.
- The skill starts duplicating a topic document; shorten it and link the authoritative document instead.

## References

- [docs/README.md](../../../docs/README.md) — all topics and their status as documentation.
- [docs/status.md](../../../docs/status.md) and [docs/backlog.md](../../../docs/backlog.md) — current state and queue.
- [docs/tech-stack.md](../../../docs/tech-stack.md) — what is borrowed, what is owned, and why.
- [docs/pitfalls.md](../../../docs/pitfalls.md) — known failure modes and how the codebase guards them.
