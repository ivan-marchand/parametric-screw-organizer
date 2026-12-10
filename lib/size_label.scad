// Front glue-in size label (e.g. "M3") for a drawer: the letter piece and
// the pocket it seats into, both in the drawer's local frame (front face at
// y=0, centered at x=34, z=H/2).
//
// Rotation sign, corrected: rotate([-90,0,0]) maps a glyph's own "up"
// direction (local +y, confirmed standard: text() draws glyphs with y
// increasing toward the top) to -z (new_z = -old_y, from the standard
// X-axis rotation matrix at theta=-90) - i.e. upside-down text once placed
// in the drawer frame (z = up). Caught from a live render showing "M3" as
// "W3" (an upside-down M). rotate([90,0,0]) gives new_z = +old_y instead
// (right-side-up), confirmed both mathematically and empirically - with a
// deliberately asymmetric glyph ("L", wide foot at the bottom of the font's
// own y-up convention), intersecting with the lower vs upper half of its
// z-range shows the foot lands in the lower half only with this sign.
// Bounding-box dimension checks alone cannot catch this kind of bug (an
// upside-down and a right-side-up version of the same string projects to
// the identical box) - this fix was confirmed with that half-volume check
// on an asymmetric glyph instead, not by box dimensions.
//
// Because rotate([90,0,0]) maps new_y = -old_z (vs. +old_z for
// rotate([-90,0,0])), the extrusion's pre-translate Y range flips from
// [0,thickness] to [-thickness,0] - the Y offsets below were re-derived
// for this sign, not reused from the old rotation.

// letter spans y in [-RAISE, POCKET] (RAISE+POCKET mm thick total)
module size_label_letter(name) {
  translate([34, POCKET, H / 2])
    rotate([90, 0, 0])
      linear_extrude(RAISE + POCKET)
        sized_text_2d(name);
}

// pocket spans y in [0, POCKET], footprint grown by GAP clearance
module size_label_pocket(name) {
  translate([34, POCKET, H / 2])
    rotate([90, 0, 0])
      linear_extrude(POCKET)
        offset(delta = GAP)
          sized_text_2d(name);
}

// inlay="no" case: raised text fused directly into the front wall, one
// piece, no pocket - stands RAISE mm proud, spanning y in [-RAISE, 0].
module size_label_raised(name) {
  translate([34, 0, H / 2])
    rotate([90, 0, 0])
      linear_extrude(RAISE)
        sized_text_2d(name);
}
