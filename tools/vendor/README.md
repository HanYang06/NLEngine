# Vendored browser audit asset

`axe.min.js` is axe-core 4.14.1 (MPL-2.0, see `axe.LICENSE`), copied unmodified from the npm package only for the dev-only `verify:foundation` browser acceptance script.
It is not imported by the engine, SDKs, browser bundles, or shipped runtime. The repository's npm peer ranges avoid installing it via the root manifest, so the audit asset is kept here; no production dependency is added.
