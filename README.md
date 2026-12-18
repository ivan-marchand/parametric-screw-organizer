# Parametric Screw Organizer

A 3D-printable screw/fastener organizer — a set of labelled drawers and the
cabinet they slide into — that anyone can customize to their own set of screw
sizes, no software engineering knowledge required.

![A printed organizer: green cabinet, red M4/M3 and orange M2.5/M2 drawers, with the filled M3 drawer taken out in front](docs/images/hero.jpg)

Everything is generated from one OpenSCAD source (`model.scad` plus
`lib/*.scad`), which works two ways:

- **In your browser**, on this repo's own GitHub Pages site. Pick your
  options, hit Generate, and download a `.zip` with one STL per part. The
  whole thing runs locally in your browser — nothing is uploaded anywhere.

  <img src="docs/images/generator.png" alt="The browser generator: length checkboxes, washers/nuts and inlay options, and the live drawer layout preview" width="500">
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

![Four generated versions: M2+M3 with 6-12mm and nuts; M3-M5 with 10-25mm and washers; M2-M4 with every length; all six sizes](docs/images/versions.jpg)

Washers and nuts always get their own double-width compartments, and every
drawer carries a depth gauge on the front to measure screws against.

| | |
| --- | --- |
| ![Overhead view of the four drawer fronts with black inlay size labels](docs/images/labels.jpg) | ![A filled M3 drawer: one compartment per length, plus washers and nuts](docs/images/filled-drawer.jpg) |
| Glue-in inlay labels (here black, in red and orange drawers) | One compartment per length, plus washers and nuts |
| ![Close-up of the depth gauge on a drawer pull with a screw laid against it](docs/images/depth-gauge.jpg) | ![The organizer with mixed store-bought screw kits next to it](docs/images/before-after.jpg) |
| The depth gauge on every pull | Sized to the screws you actually own |

## How it goes together

Each drawer hangs on a pair of rails in the cabinet that ride notches in the
drawer's sides, so the cabinet needs no shelf under a drawer and no back
wall — it's just a frame, which keeps print time and material down. Pushing a
drawer in brings the solid block at the front of its notch against the rail
tip, seating it flush; the notch stays open at the back, so a drawer can be
pulled right out when you want to empty it.

![Animation: each drawer slides into the cabinet and its inlay letter drops into place](docs/images/assembly.gif)

![Rear view: the cabinet has no back wall, so the drawers are visible from behind](docs/images/open-back.jpg)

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
  `bundle.mjs` for the single-file build)
- `dist/model-bundled.scad` — generated single-file build; `tests/bundle.test.mjs`
  fails if it drifts from `model.scad` + `lib/`

## Support the project

The Parametric Screw Organizer is free and open source. If you enjoy it, you can
[buy me a spool of filament on Ko-fi](https://ko-fi.com/ivanbuildsthings) or
[sponsor me on GitHub](https://github.com/sponsors/ivan-marchand?frequency=one-time).
Sharing a photo of your build helps too!

## Licensing

Three licenses, because three different kinds of thing live here:

| What | License | File |
| --- | --- | --- |
| Source code — `model.scad`, `lib/`, the browser generator, `tools/`, tests | MIT | [`LICENSE`](LICENSE) |
| The physical design and the models generated from it | CC BY 4.0 | [`LICENSE-DESIGN`](LICENSE-DESIGN) |
| `fonts/LiberationSans-Bold.ttf` | SIL OFL 1.1 | [`fonts/LICENSE.txt`](fonts/LICENSE.txt) |

In practice: print it, sell prints of it, remix it, fold the code into
something else — just credit the original.

The font's license covers only the font file itself. Generated STLs carry
no font data — the glyphs become mesh geometry — so models you make with
this are unaffected by it.
