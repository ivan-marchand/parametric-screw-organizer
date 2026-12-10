// Depth gauge / handle for a drawer, sized to `name`'s own screw diameters,
// centered along the drawer's own width `w` (which varies with the
// selected-lengths grid - see lib/drawer.scad). Laid out along X (the
// screw-insertion/ruler axis): x=z0 is the face the underside of the head
// touches. Y is the channel width (screw axis sits at yc), Z is vertical
// height (ledge height LEDGE_H etc).
module gauge(name, w = drawer_width(5)) {
  dia = shank_dia(name);
  pw = pocket_width(name);  // head-pocket width (Y)
  pd = pocket_depth(name);  // head-pocket depth (X)
  length = 30.0;
  lx0 = w / 2 - (pd + length + 4) / 2;
  lx1 = lx0 + pd + length + 4;
  z0 = lx0 + pd + 1.0;
  yc = -5.0; // screw axis
  gw = gauge_channel_width(name);
  ww = stop_wall_width(name); // >= pw, widened for the small sizes so the
                              // pegs either side of the notch stay printable
  gfloor = LEDGE_H - 2.0;

  difference() {
    union() {
      translate([lx0, -LEDGE_D, 0]) cube([lx1 - lx0, LEDGE_D, LEDGE_H]);
      translate([z0, yc - ww / 2, LEDGE_H]) cube([1.4, ww, 2.5]); // stop wall
    }
    translate([z0, yc - gw / 2, gfloor]) cube([length + 0.5, gw, LEDGE_H + 1 - gfloor]); // shank channel
    translate([z0 - pd, yc - pw / 2, 1.2]) cube([pd, pw, LEDGE_H + 1 - 1.2]); // head pocket
    translate([z0, yc - gw / 2, gfloor]) cube([1.4, gw, LEDGE_H + 3 - gfloor]); // notch through stop wall
    for (mm = [2:30]) {
      ln = (mm % 5 == 0) ? 3.2 : ((mm % 2 == 0) ? 2.4 : 1.6);
      tw = 0.5;
      edge = yc - 2.6;
      translate([z0 + mm - tw / 2, edge - ln, LEDGE_H - 0.6]) cube([tw, ln, LEDGE_H + 1 - (LEDGE_H - 0.6)]);
    }
    for (mm = [5, 10, 15, 20, 25, 30]) {
      cv = (mm % 10 != 0) ? -12.5 : -15.2;
      translate([z0 + mm, cv, LEDGE_H - 0.6]) sized_text(str(mm), LEDGE_H + 1 - (LEDGE_H - 0.6));
    }
  }
}
