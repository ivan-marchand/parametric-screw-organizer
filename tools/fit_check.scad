// Intersects a drawer with the cabinet bay it is meant to sit in, at the
// position it comes to rest, and emits the shared volume.
//
// Rendering every part successfully is not the same as the parts fitting
// each other: the interlock's clearances live in two files (the notch is
// cut in lib/drawer.scad, the rail is added in lib/cabinet.scad) and
// nothing in either one compares them. tests/fit.test.mjs makes this check
// against the wasm engine; the release makes it again against the parts it
// is about to publish, with the native engine that actually built them.
//
// The result is read by tools/check_fit_stl.mjs, which knows that TOUCHING
// is expected (the drawer hangs by resting its groove ceilings on the rail
// tops, so those faces are exactly coincident) and that only a result with
// extent in all three axes means real interference.
//
// Usage:
//   openscad --backend=manifold --render -o fit.stl tools/fit_check.scad
include <../lib/constants.scad>
include <../lib/text_metrics_table.scad>
include <../lib/text_labels.scad>
include <../lib/ledge.scad>
include <../lib/size_label.scad>
include <../lib/gauge.scad>
include <../lib/drawer.scad>
include <../lib/cabinet.scad>

// Registered here rather than relied on from the environment: this
// engine has no system fontconfig to fall back on, and the labels are
// geometry, not decoration - a missing font is a silently wrong part.
use <../fonts/LiberationSans-Bold.ttf>

SIZE = "M3";

LENGTHS = ALL_LENGTHS;
EXTRAS = ALL_EXTRAS;
W = drawer_width(grid_cols(LENGTHS, EXTRAS));
D = drawer_depth(grid_rows(LENGTHS, EXTRAS));

intersection() {
  cabinet(["bay"], W, D);
  // Bay 0, seated: CLR_X in from the cabinet's inner wall, front face
  // flush with the cabinet's, hanging at the height the rail tops set.
  translate([CAB_WALL + CLR_X, 0, CAB_WALL + DRAWER_HANG_Z])
    drawer(SIZE, "no", LENGTHS, EXTRAS);
}
