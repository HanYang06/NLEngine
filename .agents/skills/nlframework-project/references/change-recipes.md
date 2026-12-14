# NLFramework Change Recipes

Read only the recipe matching the change you are making. The core [project guide](../SKILL.md) owns orientation, placement, commands, and delivery rules; this file owns the per-change checklists.

## Fix a behavior bug

1. Reproduce it at the lowest layer that can fail for the right reason. Engine semantics normally belong in `packages/engine/test/` with `FakeHost`.
2. Make the regression test fail before the fix.
3. Fix the smallest responsible path. Do not change an existing assertion unless the test premise itself is wrong; if so, explain why.
4. Run the focused test, then the relevant full gate, then update status/backlog.

## Add or change a component

For a core kind, follow `docs/reference/kinds.md`: declare fields in `schema/tree/kinds.json`, implement `create` / `update` through `Host` in `packages/engine/src/kinds.ts`, add styles in `packages/engine/styles/base.css`, run `npm run gen`, and cover registry correspondence plus behavior. For an optional or business kind, use `defineKind` and pass it through `EngineOptions.kinds`; ship its own CSS and namespaced classes.

If a settings field is declared, it must have behavior. Do not add a field that is accepted but silently ignored. A settings field outside the contract must produce a settings fault.

## Add a Host capability

Extend the `Host` interface in `packages/engine/src/host.ts`, implement it in `DomHost`, and teach `FakeHost` the minimum needed for core tests. Keep browser-specific logic behind the port. Add real-browser assertions for behavior that only exists in a browser. A missing browser capability must not be reached around from `engine.ts`, `render.ts`, or `kinds.ts`.

## Change the protocol or SDK surface

Update the shared types, engine handling and validation, SDK send/receive behavior, and tests together. Keep `base` accounting and resync handling intact. Update `docs/reference/api.md` and the API snapshot when the public surface changes. Treat side-channel data such as geometry and viewport according to the existing protocol: they do not advance the version.

## Change a dependency or tool

Read `docs/design/tech-stack.md` first. Prefer the browser, platform, or Node capability; then an existing project tool; only then a new dependency with a concrete gap and a removal story. Engine runtime dependencies stay at zero. Confirm dev-only dependencies do not enter runtime imports, and keep installs reproducible.
