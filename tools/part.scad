// Renders ONE part, for .github/workflows/release.yml.
//
// model.scad lays every selected drawer, the cabinet and the letters out
// side by side in a single combined solid - right for "give me the whole
// thing", wrong for a release, where each part needs its own STL so it can
// be printed, counted and swapped independently.
//
// The release ships mix-and-match parts rather than one build per size
// combination, which it can because of two facts about the geometry:
//
//   - A drawer's footprint depends only on the lengths + washers/nuts
//     selection, which every size shares. So at a given selection all six
//     drawers are interchangeable.
//   - A cabinet's height depends only on how many drawers it holds.
//
// Six drawers plus a cabinet per bay count therefore covers all 63
// non-empty size combinations. Anything other than the standard full
// selection comes from the web page or a Customizer, not from here.
//
// Usage:
//   openscad --backend=manifold --render -o out.stl \
//     -D 'PART="drawer"' -D 'SIZE="M3"' -D 'INLAY="no"' tools/part.scad
//   openscad --backend=manifold --render -o out.stl \
//     -D 'PART="cabinet"' -D 'BAYS=6' tools/part.scad
//   openscad --backend=manifold --render -o out.stl \
//     -D 'PART="letter"' -D 'SIZE="M3"' tools/part.scad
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

PART = "drawer"; // drawer | cabinet | letter
SIZE = "M3";
INLAY = "no";    // yes | no   (drawers only)
BAYS = 6;        // cabinets only

// The release always builds the standard full selection: every length,
// plus washers and nuts. A reduced selection changes the drawer footprint,
// which would make the published parts incompatible with each other.
LENGTHS = ALL_LENGTHS;
EXTRAS = ALL_EXTRAS;

W = drawer_width(grid_cols(LENGTHS, EXTRAS));
D = drawer_depth(grid_rows(LENGTHS, EXTRAS));
CAB_CD = D + 0.4; // == cabinet.scad's own `cd`

assert(PART == "drawer" || PART == "cabinet" || PART == "letter",
       str("part.scad: PART must be drawer, cabinet or letter - got ", PART));

if (PART == "drawer") {
  // Flat on the bed already; no reorientation needed.
  drawer(SIZE, INLAY, LENGTHS, EXTRAS);
} else if (PART == "cabinet") {
  assert(BAYS >= 1 && BAYS <= len(SIZE_NAMES),
         str("part.scad: BAYS must be 1..", len(SIZE_NAMES), " - got ", BAYS));
  // cabinet() takes the list of drawer names but only ever reads its
  // length, so a list of the right size is all the information it needs.
  // Passing names here would imply the cabinet differs per size, and it
  // does not - that is the whole reason one cabinet per bay count is
  // enough. Same rotation as model.scad: onto its back, openings up.
  translate([0, 0, CAB_CD])
    rotate([-90, 0, 0])
      cabinet([for (i = [0 : BAYS - 1]) ""], W, D);
} else {
  // Same transform model.scad uses to lay a letter flat, face up.
  translate([0, -(H / 2 - SIZE_CAP / 2), POCKET])
    rotate([-90, 0, 0])
      size_label_letter(SIZE);
}
