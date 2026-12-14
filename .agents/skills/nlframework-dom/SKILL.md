---
name: nlframework-dom
description: DOM boundary and browser-behavior guide for NLFramework. Read before editing host-dom.ts, the Host port, renderer reconciliation, kind create/update/destroy, event delegation, focus, IME, scrolling, geometry, viewport, accessibility, or CSS-driven behavior. Also use for browser-only bugs involving input, keyboard navigation, modals, resize, or responsive behavior.
---

# DOM and Browser Behavior

The engine core is DOM-agnostic. The browser layer is thin, and regressions here are subtle: lost focus, stale input values, broken IME, layout thrash, or an element rebuilt when it should be moved. Keep browser-specific behavior at the adapter edge and prove it in a real browser.

## Boundary check

- `Host` in `packages/engine/src/host.ts` is the only vocabulary core code has for output and observation: create elements, set text/attributes/classes/variables/properties, insert/remove, focus, composition state, modal entry/exit, scroll, and size.
- `packages/engine/src/host-dom.ts` is the only engine source file allowed to touch `document`, `window`, `HTMLElement`, or other browser globals. It owns `DomHost`, `bindEvents`, `observeResize`, `observeViewport`, and `readViewport`.
- If core needs a new browser capability, add a `Host` method, implement it in `DomHost`, and add the minimum support needed in `packages/engine/test/fake-host.ts`. Never reach around `Host` from `engine.ts`, `render.ts`, or `kinds.ts`.
- SDKs never touch DOM or CSS. App composition wires the browser helpers. Pass `host` to `bindEvents(container, engine, host)` or IME protection silently disappears. `observeResize` and `observeViewport` return disposers; keep and call them when a mount owns them.

## DOM update rules

- Keep one tree-to-DOM path: `Renderer.ensureNode` / `ensureTree`, `patchNode`, and `reconcile`. Do not create side-channel DOM edits from engine logic.
- Live form state goes through `host.setProp`: for example `value`, `checked`, and a select's `value`. Attributes only describe defaults; after the user has typed, setting a `value` attribute no longer updates the live control. Static attributes use `setAttr`, CSS custom properties use `setVar`, and `null` removes.
- Make `Kind.update` idempotent. `update` runs whenever values may have changed, including repeated application. For text inputs and textareas, skip rewriting `value` while `host.isComposing(el)` is true, or the IME candidate window is interrupted.
- Preserve element identity. Reconcile sibling order by moving only the elements outside the longest increasing subsequence; never clear and rebuild a container for a reorder. `replace` should keep the element when the kind is unchanged and rebuild when the kind changes.
- Collection identity is the item `key`, not its position. A collection's rendered children are separate from layout children; do not mix the two models.
- Built-in kinds should construct DOM through `ctx.host.create`, update their own root element, and expose the correct `container` for children. `el` and `container` are not always the same (structured kinds may place children under an inner element).
- Reuse existing visual vocabulary: `applyCommon` for common attributes, `data-kind` / `data-variant` / `data-*` selectors, `nl-*` classes, and theme tokens. Do not collide with generic names such as `nl-card` from another package.

## Events and interaction

- Use event delegation on the container. `bindEvents` resolves the closest `[data-nl-id]` and calls `engine.dispatch`; never attach a listener per node. `mouseenter` / `mouseleave` use capture because they do not bubble; scroll uses capture with `passive: true`; resize listeners are passive. Follow these constraints when extending events.
- `engine.dispatch` walks up to the nearest ancestor with a matching handler. Keep the `{ action, prevent }` form working: only prevent the browser default when the engine says the event was handled with prevention.
- Composition protection depends on `compositionstart` / `compositionend` marking the element in `DomHost`. Both text-like kinds and the app wiring must cooperate; removing either half reintroduces the IME bug.
- Modal focus trapping, initial focus, and focus restoration belong to `DomHost.enterModal` / `exitModal`. The engine only calls them on open transitions and cleanup. Do not duplicate trap logic in kinds.
- Tab roving focus and keyboard activation for tabs are engine behavior exercised through the Host dispatch path. Add accessibility state or keyboard handling with regression coverage in both the fake-host unit tests and real-browser tests.

## Layout, geometry, and responsive behavior

- Do not read geometry in normal render or update paths. Layout reads cause synchronous layout work; the engine limits `size` / `scrollOf` reads to geometry reporting, resize-driven reporting, and page state capture for declared scroll containers.
- The browser computes layout and media/container queries. The engine reports viewport changes through `observeViewport`: window resize and visualViewport resize are coalesced with requestAnimationFrame. Do not add engine-side breakpoint math or a second layout system.
- `BREAKPOINTS` in `packages/sdk-ts/src/breakpoints.ts` and the literal CSS media thresholds must match; `packages/sdk-ts/test/responsive.test.ts` checks this. Do not assume CSS custom properties work inside media conditions.
- Container queries are explicit opt-in via the documented class; do not make every container a query container because containment changes layout and anchor behavior.
- Report geometry on scroll and container resize through the existing helpers (`reportGeometry` / `reportAllGeometry`), and keep viewport reports on their side channel: they do not advance the message version.

## Accessibility

- Map `a11y` fields through the common attributes (`role`, `aria-label`, `aria-description`, `aria-labelledby`, `aria-describedby`, `aria-live`) and let semantic kinds supply defaults only when the node did not provide one.
- Keep state attributes accurate (`aria-selected`, `aria-modal`, tabindex) and preserve native element semantics where they already provide the behavior. Do not fake semantics with generic divs when a native control fits.
- There is no automated axe audit yet. When changing modal, tabs, live regions, or keyboard behavior, add or extend explicit browser assertions for roles and focus movement; do not assume semantics from a type check.

## Cleanup, faults, and verification

- Full install and chunked install tear down the old tree first; unmount calls each kind's `destroy` hook before removing elements. Release anything a new kind or host path creates. `DomHost.exitModal` must remove its key listener and restore focus when appropriate.
- Component or host errors during create/update/destroy become `runtime` faults and must not escape `receive`; keep that isolation when editing the renderer or host adapter.
- Test core DOM semantics with `FakeHost`: attribute versus property, no value write during composition, node reuse, and event dispatch. Real browser concerns—focus trapping, actual composition events, scrolling, CSS, container queries, resize, and visual/AX behavior—belong in `tools/verify*.mjs`.
- Low unit coverage of `host-dom.ts` is expected because it is a thin browser wrapper proven by e2e. Do not add jsdom or a fake DOM only to inflate its coverage.
- Browser tests wait for concrete DOM/state conditions, never fixed sleeps. Build first with `npm run build`; run the targeted `npm run verify:*`, then `npm run verify:all` when the change crosses surfaces. A missing browser exits with code 2.

## Quick change map

- New Host operation: `host.ts` → `host-dom.ts` → `fake-host.ts` → core or kind test → real-browser test for actual DOM behavior → app wiring if required.
- New built-in kind: `schema/tree/kinds.json` → `packages/engine/src/kinds.ts` → `packages/engine/styles/base.css` → `npm run gen` → registry, behavior, and gallery/e2e coverage. Follow `docs/reference/kinds.md`.
- Browser-only bug: reproduce in a `verify*` script or a focused script using the shared harness, fix the adapter or kind, then rerun the affected scripts. Do not bury a browser workaround in the engine core.

## References

- [docs/reference/kinds.md](../../../docs/reference/kinds.md) — components, contract generation, and adding a kind.
- [docs/history/pitfalls.md](../../../docs/history/pitfalls.md) — known DOM, identity, IME, and memory failure modes.
- [docs/reference/responsive.md](../../../docs/reference/responsive.md) and [docs/design/windowing.md](../../../docs/design/windowing.md) — layout and scrolling limits.
- [docs/design/engine-core.md](../../../docs/design/engine-core.md) — pages, positions, parked subtrees, and cleanup.
