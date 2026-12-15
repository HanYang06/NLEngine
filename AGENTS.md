# AGENTS.md

NLFramework (NL for short) is a UI framework; the engine is its runtime core. It turns a serializable UI tree into DOM. This file is the root instruction for agents: it contains only what every task needs. Details belong in `.agents/skills/` and `docs/`.

`docs/` is the source of truth for behavior, status, and design intent. This file and the matching skill are the source of truth for how to work. If they disagree with the code, do not silently pick one: fix the stale artifact in the same change or stop and ask. Agent instructions are written in English; repository docs and commit messages remain in Simplified Chinese.

## Project

- Input is a serializable tree; output is live DOM. There is one tree and one path from tree to DOM.
- The engine owns node identity, update semantics, collections, page parking, events, and faults. SDKs build trees and send messages; they do not evaluate data or touch DOM. The browser owns layout.
- The engine runtime stays dependency-free.
- Current capability status lives only in [docs/status.md](docs/status.md). The open work queue lives only in [docs/backlog.md](docs/backlog.md); completed items are kept in [docs/history/backlog-archive.md](docs/history/backlog-archive.md). [docs/README.md](docs/README.md) indexes every internal document.

## Repository map

| Area                                            | Responsibility                                                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `packages/engine/`                              | Tree-to-DOM runtime: `Engine`, `Renderer`, `Host`, kinds, store, page parking, events, protocol handling.          |
| `packages/protocol/`                            | Shared TypeScript tree and message types used by the engine and SDKs.                                              |
| `packages/sdk-ts/`, `packages/sdk-py/`          | Tree builders and message SDKs. TypeScript also exposes the experimental `Handle` / `Ui` / `App` / `Router` layer. |
| `packages/create-nlframework/`                  | The `create-nlframework` npm scaffold package and its Vite templates.                                              |
| `schema/tree/`                                  | JSON Schema, the `kinds.json` component contract, and valid/invalid samples.                                       |
| `packages/components-basic/`, `packages/theme/` | Optional basic kinds and styles, and the theme controller.                                                         |
| `apps/`                                         | Demo, gallery, notes, remote, and responsive examples; these are consumers and e2e targets, not core.              |
| `tools/`                                        | Generators, browser harnesses, benchmarks, and quality gates.                                                      |
| `docs/`                                         | Internal docs: index, status, backlog, reference, design rationale, process, history.                              |

## Commands

- Install and build: `npm ci`, `npm run build`.
- Unit tests on source, no build needed: `npm test`. Python SDK tests: `npm run test:py`.
- Full local gate: `npm run check` (build, typecheck, lint, format, themes, docs, API, packages, coverage). Clean-tree CI reproduction: `npm run check:ci`.
- Real-browser acceptance: `npm run verify:all` after `npm run build`. It needs local Edge/Chrome or `NL_BROWSER`; `NL_SKIP_PY=1` skips Python. Use the targeted `verify:*` script while iterating.
- Contracts: `npm run gen` regenerates artifacts from `schema/tree/kinds.json`. `npm run check:generated` passes only when schema and generated files have no uncommitted changes, so run it on a clean tree after committing them.
- Targeted checks: `npm run check:docs`, `npm run check:api`, `npm run check:publint`, `npm run check:knip`, `npm run check:packages`, `npm run check:themes`, `npm run check:generated`.

## Non-negotiables

- **One representation.** Keep the serializable tree and live DOM. Do not add HTML-string rendering, a vnode tree, compiled render functions, a state-management layer, or a second copy of the tree.
- **Keep the boundaries.** Engine core, renderer, and kinds communicate with the outside world through `Host`. `packages/engine/src/host-dom.ts` is the only engine file that touches `document`, `window`, or `HTMLElement`. SDKs stay DOM-free and never evaluate data; the browser computes layout.
- **Identity is explicit.** Nodes are identified by `id`; collection items by `key`, never by array position. Reorder moves existing elements; do not destroy and recreate them. `order` is authoritative, with layout position as a stable fallback.
- **The contract has one source.** Settings fields come from `schema/tree/kinds.json`. Run `npm run gen`; never hand-edit generated files. Unknown settings must produce a fault, not be dropped.
- **Keep dependencies removable.** The engine runtime stays zero-dependency. Do not add React/Vue/Svelte, a vdom library, or an external state store. Borrow only behavior that can be removed without changing core semantics.
- **Evidence over claims.** Run the relevant checks before calling work done. Never weaken a test, threshold, or gate to make a change pass. Report commands actually run and gaps honestly.
- **One change at a time.** Work on one `docs/backlog.md` item, implement its acceptance criteria, and ensure `docs/status.md` evidence and gaps are updated in the same change; in Team work the Lead owns these shared files. Keep unrelated refactoring out.

## Workflow

1. Read `docs/README.md`, `docs/status.md`, the relevant backlog row, and the matching skill below. Read the topic document before changing that area.
2. State the behavior change, why it is needed, and how it will be verified. For engine semantics, write a failing behavior test first.
3. Run the smallest useful test while iterating. Before delivery run `npm run check`; for browser-visible behavior run the relevant `verify:*` script or `npm run verify:all`. If a gate could not run, say exactly what was not verified.
4. Update `docs/status.md` and the backlog using the note skill; when an item is accepted, move its backlog row to `docs/history/backlog-archive.md`. Follow `docs/process/writing.md` for documentation changes. In Team work the Lead owns these shared files; workers report evidence and gaps instead. Keep repository docs in Simplified Chinese.
5. Git work follows `nlframework-git`: for backlog work use a Chinese conventional commit with the backlog ID, for example `fix(engine): 修复异步通道版本推进（P1-05）`. On an assigned task you may commit, push your owned branch, and merge into branches you own without asking again. Only the Lead merges accepted work into the integration branch. Never merge into `main` without the user's explicit approval; never rewrite integrated or `main` history. For multi-agent execution, branch, and review rules, read `nlframework-team`.
6. Report what changed, why, which commands ran with what result, what was not verified, and remaining risk or next step.

## Skills

Read the matching skill before editing; if it conflicts with `docs/`, the docs win for current behavior and you fix the stale skill.

| Skill                                                              | Read it when                                                                                                                                                                                 |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [nlframework-project](.agents/skills/nlframework-project/SKILL.md) | Starting any non-trivial task; deciding where code belongs; handling a change end to end.                                                                                                    |
| [nlframework-team](.agents/skills/nlframework-team/SKILL.md)       | Considering or running Team: deciding whether a task qualifies for parallel work, assigning workstreams or branches, integrating team work, or waiting for a user decision during Team work. |
| [nlframework-rules](.agents/skills/nlframework-rules/SKILL.md)     | Changing engine architecture, protocol, SDK boundaries, data flow, kinds, or dependencies.                                                                                                   |
| [nlframework-dom](.agents/skills/nlframework-dom/SKILL.md)         | Touching `host-dom.ts`, renderer reconciliation, kind DOM updates, events, focus, IME, scroll, viewport, a11y, or styles.                                                                    |
| [nlframework-test](.agents/skills/nlframework-test/SKILL.md)       | Writing, changing, or reviewing tests; choosing a verification layer; coverage or e2e failures.                                                                                              |
| [nlframework-note](.agents/skills/nlframework-note/SKILL.md)       | Updating docs, status, backlog, decisions, or handoff notes.                                                                                                                                 |
| [nlframework-git](.agents/skills/nlframework-git/SKILL.md)         | Staging or committing; checking commit format, scope, or generated files.                                                                                                                    |

Standing authorization: during Team work, the project owner explicitly authorizes the Lead to arm one-shot scheduled timers for pending user questions as described in [nlframework-team](.agents/skills/nlframework-team/SKILL.md). A timer is never user approval.

## Stop and ask

- The requirement is ambiguous or has more than one reasonable interpretation.
- The change would alter the tree or message contract, public API meaning, dependency direction, or core update semantics.
- You need a new runtime dependency or a second representation of UI state.
- A rule or authoritative document appears wrong or contradictory. Do not bend the rule or bypass a gate; fix the rule in the open or ask.
- Before removing evidence, lowering a threshold, or deleting a skipped/failed test.
