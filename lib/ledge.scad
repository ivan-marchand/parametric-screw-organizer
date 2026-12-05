// 45-degree-underside label ledge: flat top at `top_z` spanning
// y in [y0, y0+TAB], front riser (TAB+1 mm tall) at y0 tapering on a true
// 45 deg slope down to a 1mm-thick lip at y0+TAB. Starts at x=0; the caller
// positions it in X via translate([x0,0,0]) ledge_wedge(...).
module ledge_wedge(w, y0, top_z) {
  pts = [[y0, top_z - 1 - TAB], [y0, top_z], [y0 + TAB, top_z], [y0 + TAB, top_z - 1]];
  rotate([90, 0, 90])
    linear_extrude(w)
      polygon(pts);
}
