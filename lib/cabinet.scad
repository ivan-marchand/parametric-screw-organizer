// Cabinet housing for `names` (the ordered list of selected sizes) - height
// scales with len(names); per-bay width/depth come from `w`/`d` (the same
// drawer_width()/drawer_depth() values the drawers themselves use for the
// current selected-lengths grid - see lib/drawer.scad), so every bay fits
// its drawer exactly regardless of which lengths were selected.
//
// Each drawer hangs on a pair of side rails that ride its own side
// notches (lib/drawer.scad), so the cabinet needs no floor under a drawer
// and no back wall:
//
//   - No shelf between stacked bays. They share one continuous opening
//     and sit directly on top of each other, separated only by CLR_Z,
//     instead of a shelf's thickness.
//   - No back lip. The notch is blind at the drawer's front, so pushing
//     the drawer in brings that solid block up against the rail's front
//     tip, which seats the drawer flush (the rail starts at
//     NOTCH_STOP_MARGIN, the notch opens at the same value, so the stop
//     lands with the drawer's front face level with the cabinet's). The
//     notch stays open at the drawer's back, so the drawer can still be
//     pulled all the way out and removed.
//
// Structured as a union() of a difference() (hollowing) plus the rails
// (added after) - same reasoning as lib/drawer.scad's ledges: the rails
// sit inside the opening's own footprint, so adding them before the
// opening cut would just have them cut away again.
module cabinet(names, w = drawer_width(5), d = drawer_depth(3)) {
  n = len(names);
  ow = w + 2 * CLR_X;
  oh = H + CLR_Z;
  cw = ow + 2 * CAB_WALL;
  ch = 2 * CAB_WALL + n * oh;
  cd = d + 0.4;
  union() {
    difference() {
      cube([cw, cd, ch]);
      // One continuous opening for every bay, open front to back.
      // Overshoots past both faces by 1mm (same convention as the floor
      // cuts in lib/drawer.scad going to H+1) to avoid a degenerate
      // coincident-face cut right at the exact boundary.
      translate([CAB_WALL, -1, CAB_WALL]) cube([ow, cd + 2, n * oh]);
      // Four recesses in the underside to seat silicone bumper feet.
      // Overshoots below z=0 so the cut breaks cleanly through the
      // bottom face rather than meeting it exactly.
      for (bx = [BUMPER_INSET, cw - BUMPER_INSET], by = [BUMPER_INSET, cd - BUMPER_INSET])
        translate([bx, by, -0.1])
          cylinder(h = BUMPER_RECESS_H + 0.1, d = BUMPER_DIA, $fn = 48);
    }
    // Side rails, one pair per bay, near the drawer's own mid-height.
    // Shorter than the groove they ride in (RAIL_H < NOTCH_H) and sat so
    // their tops, not their centres, line up with where the groove ceiling
    // comes to rest - the drawer hangs from those two faces, and all of
    // NOTCH_CLR_Z ends up as free space underneath. See lib/constants.scad.
    // Start where the notch opens, so the drawer's solid front block
    // meets the rail tip exactly at the flush position.
    // Plain rectangular section, matching the drawer's groove - see the
    // note there on why its ceiling is left as a flat overhang rather
    // than chamfered.
    rail_len = cd - NOTCH_STOP_MARGIN;
    for (i = [0 : n - 1]) {
      z = CAB_WALL + i * oh;
      translate([CAB_WALL, NOTCH_STOP_MARGIN, z + RAIL_Z])
        cube([RAIL_PROTRUSION, rail_len, RAIL_H]);
      translate([CAB_WALL + ow - RAIL_PROTRUSION, NOTCH_STOP_MARGIN, z + RAIL_Z])
        cube([RAIL_PROTRUSION, rail_len, RAIL_H]);
    }
  }
}
