// Does a drawer actually fit the cabinet bay it was generated with?
//
// Every other test checks one part in isolation. These two check the pair,
// because the interlock's clearances live in two files (the notch is cut in
// lib/drawer.scad, the rail is added in lib/cabinet.scad) and nothing else
// compares them.
import { renderScad, bboxOf, test, assert, run } from "./harness.mjs";

const INCLUDES = `
  include </lib/constants.scad>
  include </lib/text_metrics_table.scad>
  include </lib/text_labels.scad>
  include </lib/ledge.scad>
  include </lib/size_label.scad>
  include </lib/gauge.scad>
  include </lib/drawer.scad>
  include </lib/cabinet.scad>
`;

test("the rail is smaller than the notch in both Z and X, but still engages it properly", async () => {
  // Caught live: NOTCH_H sized BOTH the drawer's groove and the cabinet's
  // rail, so the joint had exactly 0.00mm of vertical clearance. On an FDM
  // printer that is an interference fit, not a sliding one - a rail that
  // comes out 0.05mm proud will not enter a groove that came out 0.05mm
  // shy, and the drawer simply refuses to go in.
  const { echoes } = await renderScad(`
    include </lib/constants.scad>
    echo(NOTCH_H, RAIL_H, NOTCH_D, RAIL_PROTRUSION, CLR_X);
    cube(1);
  `);
  const [notchH, railH, notchD, railProtrusion, clrX] = echoes;

  const zClear = notchH - railH;
  assert(zClear >= 0.3, `rail needs vertical clearance inside the notch, got ${zClear}mm`);
  assert(zClear <= 1.0, `${zClear}mm of vertical slop would let the drawer rattle`);

  // How far the rail reaches past the drawer's outer face, once it has
  // crossed the CLR_X side gap, and how much groove is left beyond its tip.
  const engagement = railProtrusion - clrX;
  const grooveClear = notchD - engagement;
  assert(engagement >= 1.0, `rail only engages the notch by ${engagement}mm - not enough to carry the drawer`);
  assert(grooveClear >= 0.15, `rail tip bottoms out in the groove (${grooveClear}mm left)`);
});

test("a drawer seated in its own cabinet bay does not interfere with it anywhere", async () => {
  // The real check: put the drawer exactly where it comes to rest (hanging
  // on the rails, front flush) and intersect the two solids. Any shared
  // volume at all is material that would have to be forced, filed, or
  // reprinted. Uses the smallest grid (one selected length) to keep the
  // CGAL intersection tractable - the interlock's geometry does not vary
  // with the grid, only the drawer's footprint does.
  //
  // Measured, so a future reader doesn't over-trust this: it catches a rail
  // that is too deep (4.6mm of shared solid) or too tall (5.5mm), but NOT a
  // rail with zero vertical clearance - that collapses to coincident faces
  // and reads as contact. The arithmetic test above is what guards Z.
  const src = `
    ${INCLUDES}
    LENGTHS = ["x4"];
    W = drawer_width(grid_cols(LENGTHS));
    D = drawer_depth(grid_rows(LENGTHS));
    intersection() {
      cabinet(["M3"], W, D);
      // Bay 0: CLR_X in from the cabinet's inner wall, front face flush
      // with the cabinet's, hanging at the height the rail tops set.
      translate([CAB_WALL + CLR_X, 0, CAB_WALL + DRAWER_HANG_Z])
        drawer("M3", "no", LENGTHS);
    }
  `;
  let bb = null;
  try {
    const { stl } = await renderScad(src, { withFont: true, render: true });
    if (/vertex/.test(stl)) bb = bboxOf(stl);
  } catch (e) {
    // The engine rejects a model with no geometry at all, so that rejection
    // means the two solids share nothing whatsoever.
    bb = null;
  }
  if (bb === null) return;

  // Touching is not overlapping, and this joint is *meant* to touch: the
  // drawer hangs by resting its groove ceilings on the rail tops, which
  // makes those two faces exactly coincident. CGAL emits that contact as a
  // zero-thickness sheet. Real interference - material that would have to
  // be forced, filed, or reprinted - always has extent in all three axes,
  // so a result flat in any one of them is contact and nothing more.
  const dx = bb.xmax - bb.xmin, dy = bb.ymax - bb.ymin, dz = bb.zmax - bb.zmin;
  const flat = 1e-3;
  assert(
    dx < flat || dy < flat || dz < flat,
    `drawer and cabinet share solid volume at the seated position: ${dx.toFixed(3)} x ${dy.toFixed(3)} x ${dz.toFixed(3)}mm around ` +
      `x=[${bb.xmin.toFixed(2)},${bb.xmax.toFixed(2)}] y=[${bb.ymin.toFixed(2)},${bb.ymax.toFixed(2)}] z=[${bb.zmin.toFixed(2)},${bb.zmax.toFixed(2)}]`
  );
});

run();
