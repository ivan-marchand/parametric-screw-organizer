# Parametric Screw Organizer

A 3D-printable screw/fastener organizer — a set of labelled drawers and the
cabinet they slide into — that anyone can customize to their own set of screw
sizes, no software engineering knowledge required.

Everything is generated from one OpenSCAD source (`model.scad` plus
`lib/*.scad`), which works three ways:

- **In your browser**, on this repo's own GitHub Pages site. Pick your
  options, hit Generate, and download a `.zip` with one STL per part. The
  whole thing runs locally in your browser — nothing is uploaded anywhere.
- **On [Thingiverse](https://www.thingiverse.com/)**, using Thingiverse's
  own Customizer — upload the single file
  [`dist/model-bundled.scad`](dist/model-bundled.scad). Thingiverse's
  Customizer won't resolve `include <lib/...>` against other uploaded
  files, so that bundle has `lib/` inlined. It's generated — edit
  `model.scad` / `lib/` and re-run `node tools/bundle.mjs`.
- **Locally**, with the [OpenSCAD](https://openscad.org/) CLI:
  ```sh
  openscad --render -o organizer.stl -D 'include_M3="yes"' -D 'inlay="yes"' model.scad
  ```

## What you can customize

| Option | Choices |
| --- | --- |
| Screw sizes | Any of M1.6, M2, M2.5, M3, M4, M5 — one drawer each |
| Lengths | Any of 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 25mm (one shared list, applied to every drawer) |
| Front label | A separate glue-in inlay letter, or text raised directly on the drawer front |

The drawer resizes itself to whatever you pick: compartments are packed into
a rows × columns grid sized to fit exactly, so deselecting lengths makes the
drawer physically smaller rather than leaving empty slots.

Washers and nuts always get their own double-width compartments, and every
drawer carries a depth gauge on the front to measure screws against.

## How it goes together

Each drawer hangs on a pair of rails in the cabinet that ride notches in the
drawer's sides, so the cabinet needs no shelf under a drawer and no back
wall — it's just a frame, which keeps print time and material down. Pushing a
drawer in brings the solid block at the front of its notch against the rail
tip, seating it flush; the notch stays open at the back, so a drawer can be
pulled right out when you want to empty it.

## Development

Dev tooling only — the shipped model is plain OpenSCAD, not a Node project.

```sh
npm install      # openscad-wasm + fflate, used by the tests
./tests/run-all.sh
```

Tests render real geometry through `openscad-wasm` and assert on the
resulting STL, so they're slow (minutes per suite) but check the actual
shapes rather than the source text.

- `lib/*.scad` — the model, one module per part
- `index.html` / `app.js` / `worker.js` / `schematic.js` — the browser page;
  rendering happens in a Web Worker so the page stays responsive
- `vendor/` — vendored browser builds, so the page needs no CDN at runtime
  (see `vendor/README.md`)
- `tools/` — generators (text metrics table, preview image, and
  `bundle.mjs` for the single-file Thingiverse build)
- `dist/model-bundled.scad` — generated single-file build; `tests/bundle.test.mjs`
  fails if it drifts from `model.scad` + `lib/`
