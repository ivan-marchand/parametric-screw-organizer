// Parametric screw organizer - generates a cabinet, one drawer per selected
// screw size, and (if inlay=yes) the loose glue-in front-label letters, all
// pre-oriented for printing and laid out side by side in one combined STL.
//
// Works unmodified on: Thingiverse's Customizer, this project's own
// self-hosted web page, and the native `openscad` CLI locally / in CI.
// Text uses "Liberation Sans:style=Bold" (see lib/text_labels.scad) - no
// use<> needed, since it's auto-bundled everywhere this model runs.

include <lib/constants.scad>
include <lib/text_metrics_table.scad>
include <lib/text_labels.scad>
include <lib/ledge.scad>
include <lib/size_label.scad>
include <lib/gauge.scad>
include <lib/drawer.scad>
include <lib/cabinet.scad>

/* [Sizes] */
include_M1_6 = "no";  // [yes, no]
include_M2   = "yes"; // [yes, no]
include_M2_5 = "no";  // [yes, no]
include_M3   = "yes"; // [yes, no]
include_M4   = "yes"; // [yes, no]
include_M5   = "no";  // [yes, no]
/* [Lengths] */
include_4mm  = "yes"; // [yes, no]
include_5mm  = "yes"; // [yes, no]
include_6mm  = "yes"; // [yes, no]
include_8mm  = "yes"; // [yes, no]
include_10mm = "yes"; // [yes, no]
include_12mm = "yes"; // [yes, no]
include_14mm = "yes"; // [yes, no]
include_16mm = "yes"; // [yes, no]
include_18mm = "yes"; // [yes, no]
include_20mm = "yes"; // [yes, no]
include_25mm = "yes"; // [yes, no]
/* [Options] */
inlay = "yes"; // [yes, no]

// Everything below is internal. The Customizer only offers variables
// declared above this marker as parameters - without it, it would also
// put every derived value and every dimensional constant on the form.
// tools/bundle.mjs also splits the file here, so the single-file
// Thingiverse bundle keeps its parameters at the top where the
// Customizer looks for them.
/* [Hidden] */

SELECTED = [
  for (i = [0 : len(SIZE_NAMES) - 1])
    if ([include_M1_6, include_M2, include_M2_5, include_M3, include_M4, include_M5][i] == "yes")
      SIZE_NAMES[i]
];

LENGTH_FLAGS = [include_4mm, include_5mm, include_6mm, include_8mm, include_10mm,
                include_12mm, include_14mm, include_16mm, include_18mm, include_20mm, include_25mm];

SELECTED_LENGTHS = [
  for (i = [0 : len(ALL_LENGTHS) - 1])
    if (LENGTH_FLAGS[i] == "yes")
      ALL_LENGTHS[i]
];

assert(len(SELECTED) > 0, "select at least one screw size");
assert(len(SELECTED_LENGTHS) > 0, "select at least one length");

N = len(SELECTED);
OH = H + CLR_Z;
CH = 2 * CAB_WALL + N * OH; // cabinet height, depends on N (no shelves - drawers hang on side rails)

// Every drawer shares the same SELECTED_LENGTHS, so they all share the same
// grid (rows x cols) and therefore the same width/depth - computed once
// here and reused below, rather than duplicating the grid math per site.
DRAWER_W = drawer_width(grid_cols(SELECTED_LENGTHS));
DRAWER_D = drawer_depth(grid_rows(SELECTED_LENGTHS));
CAB_CD = DRAWER_D + 0.4; // cabinet depth, == cabinet.scad's own `cd` (no back wall)

DRAWER_SPACING = DRAWER_W + 10; // > DRAWER_W, so drawers never touch along X
LETTER_SPACING = SIZE_MAXW + 5; // > SIZE_MAXW, so letters never touch along X
Y_CABINET = DRAWER_D + 20; // clears every drawer's own Y extent (0..DRAWER_D)
Y_LETTERS = Y_CABINET + CH + 20; // clears the (rotated) cabinet's own Y extent (0..CH)

// Drawers: print flat, no reorientation needed.
for (i = [0 : N - 1])
  translate([i * DRAWER_SPACING, 0, 0])
    drawer(SELECTED[i], inlay, SELECTED_LENGTHS);

// Cabinet: rotate onto its back, openings up. Verified empirically (not
// assumed): rotate([-90,0,0]) maps old Y (0..CAB_CD, the opening/depth
// axis) to new Z running CAB_CD..0, i.e. the open/front side lands at the
// top once shifted up by CAB_CD - translate by [*, Y_CABINET, CAB_CD] first
// (translate is outermost, so it's applied to the already-rotated result).
translate([0, Y_CABINET, CAB_CD])
  rotate([-90, 0, 0])
    cabinet(SELECTED, DRAWER_W, DRAWER_D);

// Loose inlay letters: flat, face up, one next to each drawer's own slot.
// Verified empirically: size_label_letter() already sits in the drawer's
// local frame (y in [-RAISE,POCKET], z centered on H/2 across a SIZE_CAP=11mm
// cap height); a further rotate([-90,0,0]) maps that to new_z in
// [-POCKET,RAISE] (shift +POCKET -> [0, RAISE+POCKET], lying flat) and
// new_y in [H/2-SIZE_CAP/2, H/2+SIZE_CAP/2] (shift by -(H/2-SIZE_CAP/2) to
// start at 0).
if (inlay == "yes") {
  for (i = [0 : N - 1])
    translate([i * LETTER_SPACING, Y_LETTERS - (H / 2 - SIZE_CAP / 2), POCKET])
      rotate([-90, 0, 0])
        size_label_letter(SELECTED[i]);
}
