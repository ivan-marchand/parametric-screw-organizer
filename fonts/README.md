# Bundled font

`LiberationSans-Bold.ttf` — Liberation Sans Bold, version 2.00.1.

- Digitized data copyright © 2010 Google Corporation
- Copyright © 2012 Red Hat, Inc.
- Reserved Font Name: "Liberation"
- Licensed under the SIL Open Font License v1.1 — full text in
  [`LICENSE.txt`](LICENSE.txt), FAQ at <https://openfontlicense.org>

## Why it's committed here

Every drawer carries its size on the front and a label in each
compartment, so text is load-bearing geometry rather than decoration. The
browser generator renders in a Web Worker against `openscad-wasm`, which
has no system fonts to fall back on — the font has to be fetched and
mounted into its virtual filesystem (see `worker.js`), so it ships with
the repo like the rest of `vendor/`.

Pinning the exact file also keeps output reproducible. Glyph outlines
decide the label geometry, so a different version of "Liberation Sans"
would silently produce different STLs, and
`lib/text_metrics_table.scad` holds width metrics precomputed against
*this* file (see `tools/generate_text_metrics.mjs`). Replacing the font
means regenerating that table.

## License notes

The OFL is permissive and this project's use is well inside it, but two
points are worth recording so nobody has to re-derive them:

- **Models generated with it are unencumbered.** The OFL does not reach
  documents that embed the font, and here the glyphs are converted to
  mesh geometry — no font data ends up in the STLs at all.
- **The Reserved Font Name only binds modified copies.** The file is
  redistributed verbatim and is not renamed, so that clause doesn't
  apply.

What the license *does* require of this repo is that the font travel with
its copyright notice and license text, which is what this directory
carries. Keep both alongside the `.ttf` if it is ever moved or vendored
elsewhere.
