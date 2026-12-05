// Renders a label using its precomputed [fontsize, xscale] from
// lib/text_metrics_table.scad - never measures text at render time.
// Uses "Liberation Sans:style=Bold", OpenSCAD's own recommended portable
// font - auto-bundled by desktop OpenSCAD, the official OpenSCAD Playground,
// and this project's own self-hosted web page, all with no `use<>`
// statement needed (confirmed empirically: a DejaVu Sans Bold + use<> first
// attempt failed on the official Playground specifically, since it doesn't
// auto-fetch a use<>'d file from wherever the main .scad came from).

// The 2D (unextruded) glyph outline, squished in X only if needed - exposed
// separately from sized_text() so callers that need the flat outline itself
// (e.g. to offset() it for a clearance pocket) don't have to re-extrude and
// re-flatten a solid.
module sized_text_2d(txt) {
  // search(..., 1, 0)[0] is a bare number (the index) when found, but an
  // empty list `[]` (not undef) when nothing matches - is_num() is the
  // real found/not-found check.
  idx = search([txt], TEXT_METRICS, 1, 0)[0];
  assert(is_num(idx), str("no precomputed text metrics for '", txt, "' - add it to lib/text_metrics_table.scad"));
  m = TEXT_METRICS[idx];
  scale([m[2], 1, 1])
    text(txt, size = m[1], font = "Liberation Sans:style=Bold", halign = "center", valign = "center");
}

module sized_text(txt, thickness) {
  linear_extrude(thickness) sized_text_2d(txt);
}
