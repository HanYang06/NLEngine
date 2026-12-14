---
name: nlframework-test
description: Testing and verification rules for NLFramework. Read before writing, changing, or reviewing tests; choosing a test layer; chasing coverage; fixing a flaky test; adding samples; or running unit, browser, Python, or full-gate verification. Use whenever you need evidence that a behavior actually works.
---

# Testing and Verification

A test exists to fail when behavior is wrong. Tests are evidence, not a score to maximize, and a green run is only useful when it exercised the right layer.

## Before writing a test

Answer these three questions:

1. Which behavior does this test prove?
2. If someone breaks that behavior, will this test fail?
3. Will a failure message point to which node, field, step, or expectation is wrong?

If you cannot answer them, the test is not ready. For a bug, reproduce the failure first, then fix the implementation. Do not change an assertion to match buggy output; if the test premise itself was wrong, say so explicitly and explain the corrected behavior.

## Assert behavior, not shape

Assert observable outcomes: returned values, thrown errors or fault codes/messages, emitted protocol messages, changed DOM/store state, retained element identity, or the result of an operation. Do not settle for `is not None`, type checks, private-property values, internal call counts, or other implementation details.

Good assertions for this repository:

- After a semantic update, the node exists with the expected text/settings, or the node was removed. For a fault, assert the specific fault code and the relevant context, not merely that something failed.
- After a reorder, the order is right and unchanged elements were reused. A create/insert count or `FakeHost` observation is stronger evidence than a screenshot alone.
- After an input patch, the live property has the expected value; a no-op patch leaves it untouched; a write during composition is deferred rather than overwriting the user's text.
- After a protocol message with the wrong base, the engine emits `resync` with its current version, records a stale fault, and does not apply the message.

Use descriptive names. One test should prove one behavior; several assertions are fine when they jointly prove that behavior. Keep arrange / act / assert clear. Inject IDs or clocks when a test needs determinism.

## Choose the right layer

| What you are proving | Layer and location | Command |
| --- | --- | --- |
| Engine semantics, SDK logic, theme controller, gate scripts | Vitest under `packages/*/test/` and `tools/test/`; use `FakeHost` for engine behavior. | `npm test` |
| Python SDK and promised cross-language parity | Python tests and Python-to-JS engine check. | `npm run test:py`, `npm run verify:py` |
| Real DOM, focus, keyboard, IME, scroll, resize, CSS, theme switching, reconnection | Browser scripts under `tools/verify*.mjs` using the shared e2e harness. | `npm run verify:*` or `npm run verify:all` |
| Whole repository quality | Build, typecheck, lint, format, contract, docs, API, package, and coverage gates. | `npm run check` / `npm run check:ci` |

- Vitest resolves `@nl/*` to package sources through aliases. `npm test` does not need `dist/` and does not require a prior build. Its `pretest` still regenerates contracts and checks themes.
- Apps and browser scripts import built output. Run `npm run build` before `verify*`. The browser scripts use a real local Edge/Chrome, a browser passed by `NL_BROWSER`, or exit with code 2 when none is found.
- Engine unit tests use `FakeHost` (`packages/engine/test/fake-host.ts`), not jsdom. Do not add jsdom to test engine semantics. Browser-specific behavior is proven in a real browser.
- Gate scripts have their own negative fixtures under `tools/test/`. When changing a gate, add or update a fixture that must fail; otherwise the gate is untested.

## Writing browser tests

- Reuse `tools/e2e.mjs`: it starts the server with `PORT=0`, reads the real address from the `READY` line, and cleans up. Do not hardcode ports or write a second server harness.
- Wait on concrete DOM or state conditions with the shared `waitUntil` / `page.waitForFunction` helpers. Never use a fixed sleep as an assertion.
- On failure, inspect the screenshot under `test-results/<script>/failure.png` and the script's timeout/state output. CI uploads failure screenshots and coverage artifacts.
- Test actual browser behavior: e.g. focus after modal close, tab arrow-key movement, composition not clobbering an input value, scroll window padding and item replacement, viewport breakpoints, or reconnection. A unit test alone cannot prove these.
- `host-dom.ts` has deliberately low unit coverage because it is a thin wrapper over browser primitives. Do not invent a fake DOM test just to raise that number; extend the corresponding `verify*` script instead.

## Coverage and samples

- Coverage is a probe for untested areas, not a goal. Thresholds live in `vitest.config.ts` and may only be raised, never lowered to make CI pass. Do not add tests that only assert truthiness, type, or non-emptiness to chase a number.
- Coverage includes `packages/*/src` and excludes a short list of pure type/forwarding files. If you add a new pure type file, update the exclude list; if an excluded file starts containing runtime code, remove it from the exclude list.
- Positive schema samples live in `schema/tree/example/` and must pass the schema. Negative samples live in `schema/tree/invalid/` and are driven by its manifest: register every new negative sample there. Engine-level negatives assert the specific fault and message fragment.
- Duplicate `order` is legal and uses the stable layout fallback. Do not add it as an invalid sample.

## Commands and reporting

- Focused run: `npm test -- packages/engine/test/engine.test.ts` (or another test path).
- Coverage: `npm run test:coverage`. Full gate: `npm run check`; clean CI reproduction: `npm run check:ci`.
- Cross-language: `npm run test:py`, `npm run verify:py`.
- Browser: `npm run build` then the relevant `npm run verify:*`; `npm run verify:all` for the full set; set `NL_SKIP_PY=1` only when intentionally skipping Python.

Before calling work complete, run the relevant behavior tests and full gate that the change warrants. Update `docs/status.md` with actual evidence and gaps; when the acceptance is truly met, move the backlog row from `docs/backlog.md` to `docs/history/backlog-archive.md`. In Team work the Lead owns these shared files; workers report evidence and gaps to the Lead instead of editing them. In the handoff report, list the commands actually run and their outcomes, then state plainly what could not be verified here.

## Known blind spots to respect

- The API snapshot locks exported names, not signatures; `tsc` still has to prove types.
- Automated axe checks run only in `verify:foundation`. There is no visual-regression suite and no Firefox/WebKit matrix. Do not claim those checks from a green unit run.
- Browser screenshots uploaded by CI are failure artifacts, not visual approval.
- A general `npm run check` does not replace real-browser checks for browser-visible behavior, and it does not run `verify:all` or Python SDK tests by itself. Name the extra command you ran.

## References

- [docs/process/testing.md](../../../docs/process/testing.md) — test layers, commands, coverage policy, samples, and CI.
- [docs/history/pitfalls.md](../../../docs/history/pitfalls.md) — failure modes worth turning into regression tests.
- [docs/status.md](../../../docs/status.md) — where evidence and gaps must be recorded.
