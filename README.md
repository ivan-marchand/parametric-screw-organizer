# Parametric Screw Organizer

A 3D-printable screw/fastener organizer — a set of labelled drawers and the
cabinet they slide into — that anyone can customize to their own set of screw
sizes, no software engineering knowledge required.

Everything is generated from one OpenSCAD source (`model.scad` plus
`lib/*.scad`), which works three ways:

- **In your browser**, on this repo's own GitHub Pages site. Pick your
  options, hit Generate, and download a `.zip` with one STL per part. The
  whole thing runs locally in your browser — nothing is uploaded anywhere.
- **Published to a model-sharing site**, as the single file
  [`dist/model-bundled.scad`](dist/model-bundled.scad). Customizer-style
  tools generally won't resolve `include <lib/...>` against other
  uploaded files, so that bundle has `lib/` inlined and is the one to
  publish. It's generated — edit `model.scad` / `lib/` and re-run
  `node tools/bundle.mjs`.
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
  `bundle.mjs` for the single-file build to publish)
- `dist/model-bundled.scad` — generated single-file build; `tests/bundle.test.mjs`
  fails if it drifts from `model.scad` + `lib/`

## Licensing

Three licenses, because three different kinds of thing live here:

| What | License | File |
| --- | --- | --- |
| Source code — `model.scad`, `lib/`, the browser generator, `tools/`, tests | MIT | [`LICENSE`](LICENSE) |
| The physical design and the models generated from it | CC BY 4.0 | [`LICENSE-DESIGN`](LICENSE-DESIGN) |
| `fonts/LiberationSans-Bold.ttf` | SIL OFL 1.1 | [`fonts/LICENSE.txt`](fonts/LICENSE.txt) |

In practice: print it, sell prints of it, remix it, fold the code into
something else — just credit the original. If you publish it on a
model-sharing site, pick CC BY there too, so the two don't contradict
each other.

The font's license covers only the font file itself. Generated STLs carry
no font data — the glyphs become mesh geometry — so models you make with
this are unaffected by it.
