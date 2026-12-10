# Vendored dependencies

Vendored rather than fetched from a CDN at runtime, so the self-hosted
generator page works entirely from this repo's own GitHub Pages site with
no third-party runtime dependency.

- `openscad.js` + `openscad.wasm` - the official WebAssembly build of
  [OpenSCAD](https://openscad.org/), taken verbatim from the
  `openscad-2026.11-RC0` release
  (`OpenSCAD-2026.11-RC0-WebAssembly-web.zip`, SHA256
  `cd2f27beacc023f81a77ad66500bfca35bdf2a58d3ae9bfeb6b830de3b08ac71`),
  licensed GPL-2.0. Loaded by `../worker.js`.
- `fflate.js` - the `fflate` npm package's `esm/browser.js`
  (https://www.npmjs.com/package/fflate), used to zip multiple STL files
  into one download, licensed MIT. Loaded by `../worker.js` and
  `../app.js`.

## Why this OpenSCAD build

It replaced the `openscad-wasm` npm package (v0.0.4), which is abandoned
- last published July 2025 - and predates the **Manifold** backend, so
every render was full CGAL. On the same drawer that is ~2m40s against
~0.6s, and the page renders one part per selected size plus a cabinet, so
the difference is the page being usable rather than something you start
and walk away from.

It is also the version `.github/workflows/release.yml` and
`tools/fetch_test_engine.mjs` pin, so the page, the tests and the
published STLs all come out of one engine. Keep those three in step when
bumping it.

Two files instead of one: the `.wasm` is a real binary here, where the
old package inlined it into a single 13.9MB JavaScript file. Both must
sit in the same directory - the loader resolves `openscad.wasm` relative
to itself - and the `.wasm` should be served as `application/wasm` so it
can be compiled while it streams. It still works without that, via a
slower fallback, which makes a missing MIME type easy not to notice.

## The one CDN exception

The optional post-generation 3D preview in `../app.js` loads `three.js`
and its STLLoader/OrbitControls addons from jsdelivr rather than being
vendored. It is lazy - nothing loads until a model has been generated -
and purely cosmetic: the download never depends on it.
