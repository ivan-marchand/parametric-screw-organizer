import { renderScad, bboxOf, vertexCountInBox, test, assert, assertClose, assertNoManifoldWarnings, run } from "./harness.mjs";

test("the gauge head-pocket width and depth exceed each size's own head diameter", async () => {
  for (const name of ["M1.6", "M2", "M2.5", "M3", "M4", "M5"]) {
    const { echoes } = await renderScad(`
      include </lib/constants.scad>
      echo(head_dia("${name}"), pocket_width("${name}"), pocket_depth("${name}"));
      cube(1);
    `);
    const [hd, pw, pd] = echoes;
    assert(pw > hd && pd > hd, `${name}: pocket (${pw}x${pd}) does not exceed head ${hd}`);
  }
});

test("every size's stop-wall pegs are at least GAUGE_PEG_W wide", async () => {
  // The stop wall is split in two by the shank notch, leaving a peg either
  // side. Sizing that wall to the head pocket alone (which is what it used
  // to do) makes the pegs as narrow as the head is - 1.07mm for M2, 0.88mm
  // for M1.6, two extrusions at a 0.4mm nozzle. Printed, they look and feel
  // like they would snap off. The wall is now widened past the pocket for
  // the small sizes so every peg keeps a printable amount of material.
  for (const name of ["M1.6", "M2", "M2.5", "M3", "M4", "M5"]) {
    const { echoes } = await renderScad(`
      include </lib/constants.scad>
      echo(gauge_peg_width("${name}"), GAUGE_PEG_W, stop_wall_width("${name}"), pocket_width("${name}"));
      cube(1);
    `);
    const [peg, minPeg, wallW, pw] = echoes;
    assert(peg >= minPeg, `${name}: peg is only ${peg}mm wide, want >= ${minPeg}mm`);
    // The wall must still cover the head pocket - a wall narrower than the
    // pocket would leave the head's outer edges unsupported.
    assert(wallW >= pw, `${name}: stop wall (${wallW}) is narrower than its head pocket (${pw})`);
  }
});

test("the rendered stop wall really is that wide, and the shank notch still runs through it", async () => {
  // The arithmetic above only proves the formula. This proves the solid:
  // the stop wall is the only thing on the whole gauge standing above the
  // ledge, so a thin slab taken above LEDGE_H isolates it exactly.
  const { echoes } = await renderScad(`
    include </lib/constants.scad>
    echo(LEDGE_H, stop_wall_width("M2"), gauge_channel_width("M2"), GAUGE_PEG_W);
    cube(1);
  `);
  const [ledgeH, wallW, channelW] = echoes;
  const yc = -5.0; // gauge.scad's screw axis

  const { stl } = await renderScad(`
    include </lib/constants.scad>
    include </lib/text_metrics_table.scad>
    include </lib/text_labels.scad>
    include </lib/gauge.scad>
    intersection() {
      gauge("M2");
      translate([-500, -500, ${ledgeH + 0.5}]) cube([1000, 1000, 1.0]);
    }
  `, { withFont: true, render: true });

  const bb = bboxOf(stl);
  assertClose(bb.ymax - bb.ymin, wallW, 1e-3);

  // Hollow down the middle - otherwise the "wall" would be one solid block
  // and the screw could not pass through it at all.
  const inside = vertexCountInBox(stl, { ymin: yc - channelW / 2 + 0.2, ymax: yc + channelW / 2 - 0.2 });
  assert(inside === 0, `expected the shank notch to run clear through the stop wall, found ${inside} vertices in it`);
});

test("the depth gauge fits inside the drawer it is attached to, at the narrowest possible grid", async () => {
  // The gauge is centred on the drawer's width, so if it is longer than
  // the drawer it overhangs BOTH walls and hangs in mid-air. M5 has the
  // deepest head pocket and therefore the longest gauge (43.85mm), and
  // the narrowest grid is what gives it the least room to fit into.
  const { echoes } = await renderScad(`
    include </lib/constants.scad>
    include </lib/drawer.scad>
    echo(drawer_width(MIN_COLS));
    for (n = SIZE_NAMES) echo(pocket_depth(n) + 30 + 4);
    cube(1);
  `);
  const minWidth = echoes[0];
  for (const gaugeLen of echoes.slice(1)) {
    assert(gaugeLen <= minWidth, `a ${gaugeLen}mm gauge does not fit a ${minWidth}mm drawer`);
  }

  // ...and prove it on the real solid for the worst case, rather than
  // trusting the formula the geometry is supposed to follow.
  const { stl } = await renderScad(`
    include </lib/constants.scad>
    include </lib/text_metrics_table.scad>
    include </lib/text_labels.scad>
    include </lib/drawer.scad>
    include </lib/gauge.scad>
    gauge("M5", drawer_width(MIN_COLS));
  `, { withFont: true, render: true });
  const bb = bboxOf(stl);
  assert(bb.xmin >= -1e-6, `the gauge overhangs the drawer's left wall by ${-bb.xmin}mm`);
  assert(bb.xmax <= minWidth + 1e-6, `the gauge overhangs the drawer's right wall by ${bb.xmax - minWidth}mm`);
});

test("gauge renders without CGAL/manifold warnings for the smallest and largest sizes", async () => {
  for (const name of ["M1.6", "M5"]) {
    const { warnings } = await renderScad(`
      include </lib/constants.scad>
      include </lib/text_metrics_table.scad>
      include </lib/text_labels.scad>
      include </lib/gauge.scad>
      gauge("${name}");
    `, { withFont: true, render: true });
    assertNoManifoldWarnings(warnings);
  }
});

run();
