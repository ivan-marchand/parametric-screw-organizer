# Vendored dependencies

Both files here are verbatim copies of their npm packages' browser ESM
builds, vendored (rather than fetched from a CDN at runtime) so the
self-hosted generator page works entirely from this repo's own GitHub
Pages site, with no third-party runtime dependency.

- `openscad-wasm.js` - the `openscad-wasm` npm package (v0.0.4,
  https://www.npmjs.com/package/openscad-wasm), a WebAssembly build of
  [OpenSCAD](https://openscad.org/), licensed GPL-2.0.
- `fflate.js` - the `fflate` npm package's `esm/browser.js`
  (https://www.npmjs.com/package/fflate), used to zip multiple STL files
  into one download, licensed MIT.

Used by `../worker.js` (the background render worker) and `../app.js`
(the page logic), which this repo's root `index.html` loads.

The optional post-generation 3D preview (in `../app.js`) is the one
exception that does load live from a CDN (jsdelivr, `three.js` + its
STLLoader/OrbitControls addons) rather than being vendored - it's loaded
lazily, only after a model has actually been generated, and purely cosmetic
(the download itself never depends on it).
