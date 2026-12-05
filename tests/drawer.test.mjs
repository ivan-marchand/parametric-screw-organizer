import { renderScad, bboxOf, test, assert, assertEqual, assertClose, assertNoManifoldWarnings, assertAssertionFailure, run } from "./harness.mjs";

const INCLUDES = `
  include </lib/constants.scad>
  include </lib/text_metrics_table.scad>
  include </lib/text_labels.scad>
  include </lib/ledge.scad>
  include </lib/size_label.scad>
  include </lib/gauge.scad>
  include </lib/drawer.scad>
`;

test("drawer renders without manifold warnings and matches its own computed width x H (default/full lengths)", async () => {
  for (const name of ["M1.6", "M2", "M2.5", "M3", "M4", "M5"]) {
    for (const inlay of ["yes", "no"]) {
      const { stl, warnings, echoes } = await renderScad(`
        ${INCLUDES}
        echo(drawer_width(grid_cols(ALL_LENGTHS)), H);
        drawer("${name}", "${inlay}");
      `, { withFont: true, render: true });
      assertNoManifoldWarnings(warnings);
      const [expectedW, expectedH] = echoes;
      const bb = bboxOf(stl);
      assertClose(bb.xmax - bb.xmin, expectedW, 1e-3);
      assertClose(bb.zmax, expectedH, 1e-3);
    }
  }
});

test("inlay=no fuses raised text into the front wall at the label's own X position; inlay=yes does not", async () => {
  // Isolate just the label region (x~24..44, around the label's x=34 center)
  // from the whole drawer via intersection(), since the gauge handle (a
  // separate feature, at a different X range) already extends to y<0
  // regardless of inlay and would otherwise confound a plain bbox check.
  const sliceStl = (inlay) => `
    ${INCLUDES}
    intersection() {
      drawer("M3", "${inlay}");
      translate([24, -2, 0]) cube([20, 2, H]);
    }
  `;
  const noBb = bboxOf((await renderScad(sliceStl("no"), { withFont: true })).stl);
  const yesBb = bboxOf((await renderScad(sliceStl("yes"), { withFont: true })).stl);
  assert(noBb.ymin < 0, "inlay=no should have raised text protruding past y=0 at the label's X position");
  assert(yesBb.ymin >= 0, "inlay=yes should have no protrusion at the label's X position - only a pocket");
});

test("the first compartment's ledge and row label actually survive (not removed by the pocket cut)", async () => {
  // Caught live: a real render showed every compartment with no ledge or
  // label at all - lumping the ledge/label into the same union() as the
  // pocket cut (inside one difference()) let the cut remove them too,
  // since OpenSCAD's difference() has no "this addition happened after
  // that cut" ordering. Isolate just the first compartment's label-height
  // slice (z in [top,H], the text's own extrusion range) and confirm it's
  // not empty - the previous bug would leave this region fully hollow.
  // Derived from the constants rather than hardcoded - these numbers
  // move whenever H or SIDE changes, and a stale probe here would sample
  // empty space and "pass" for the wrong reason.
  const { echoes } = await renderScad(`
    ${INCLUDES}
    echo(H, H - 0.8, SIDE, CW, FRONT, TAB);
    cube(1);
  `);
  const [h, top, side, cw, front, tab] = echoes;

  const { stl } = await renderScad(`
    ${INCLUDES}
    intersection() {
      drawer("M3", "yes");
      translate([${side}, ${front}, ${top}]) cube([${cw}, ${tab}, ${h - top}]);
    }
  `, { withFont: true });
  const verts = [...stl.matchAll(/vertex/g)];
  assert(verts.length > 0, "expected the first compartment's ledge/label geometry to be present, found none");
});

test("drawer() rejects an invalid inlay value loudly", async () => {
  await assertAssertionFailure(renderScad(`${INCLUDES}\ndrawer("M3", "maybe");`, { withFont: true }));
});

test("build_rows()/grid_rows()/grid_cols() pack every selection into exactly grid_rows() non-empty rows, none over grid_cols()'s cap, with no item lost", async () => {
  // Regression guard for a real bug found during development: a naive
  // left-to-right fill (lengths, then washers, then nuts) could need MORE
  // rows than grid_rows() predicted whenever washers+nuts (2+2=4) didn't
  // both fit in the row grid_rows()/grid_cols() assumed they would - e.g.
  // 2 lengths selected (total weight 6) only packs into 2 rows of 3 if
  // washers and nuts land in *different* rows, paired with a length each.
  // That mismatch would silently clip compartments outside the drawer's
  // own computed depth. Covers every selection size from 1 to all 11
  // lengths, using a non-contiguous subset where sizes allow, since a real
  // user can deselect any combination, not just a prefix.
  const ALL = ["x4", "x5", "x6", "x8", "x10", "x12", "x14", "x16", "x18", "x20", "x25"];
  const selections = [
    ["x4"], ["x4", "x25"], ["x4", "x6"], ["x5", "x8", "x18"],
    ["x4", "x6", "x10", "x14", "x18"], ALL.slice(0, 7), ALL.slice(0, 10), ALL,
  ];
  for (const selected of selections) {
    const src = `
      ${INCLUDES}
      selected = ${JSON.stringify(selected)};
      rows = build_rows(selected);
      R = grid_rows(selected);
      C = grid_cols(selected);
      T = len(selected) + 4;
      assert(len(rows) == R, str("expected exactly ", R, " rows, got ", len(rows)));
      for (row = rows) assert(len(row) > 0, "found an empty row - wasted a whole row's depth");
      row_weights = [for (row = rows) [for (x = row) 1] * [for (x = row) x[1]]];
      for (rw = row_weights) assert(rw <= C, str("row weight ", rw, " exceeds cap ", C));
      grand_total = [for (x = row_weights) 1] * row_weights;
      assert(grand_total == T, str("expected total weight ", T, ", got ", grand_total));
      cube(1);
    `;
    await renderScad(src); // throws (via OpenSCAD's own assert()) if any invariant is violated
  }
});

test("the drawer's own bounding box shrinks as fewer lengths are selected, instead of leaving an oversized, partly-empty grid", async () => {
  const ALL = ["x4", "x5", "x6", "x8", "x10", "x12", "x14", "x16", "x18", "x20", "x25"];
  const full = await renderScad(`${INCLUDES}\ndrawer("M3", "yes", ${JSON.stringify(ALL)});`, { withFont: true, render: true });
  const reduced = await renderScad(`${INCLUDES}\ndrawer("M3", "yes", ["x4", "x6"]);`, { withFont: true, render: true });
  assertNoManifoldWarnings(full.warnings);
  assertNoManifoldWarnings(reduced.warnings);
  const fullBb = bboxOf(full.stl);
  const reducedBb = bboxOf(reduced.stl);
  assert(
    reducedBb.xmax - reducedBb.xmin < fullBb.xmax - fullBb.xmin,
    `expected a narrower drawer with only 2 lengths selected, got width ${reducedBb.xmax - reducedBb.xmin} vs full ${fullBb.xmax - fullBb.xmin}`
  );
  assert(
    reducedBb.ymax - reducedBb.ymin < fullBb.ymax - fullBb.ymin,
    `expected a shallower drawer with only 2 lengths selected, got depth ${reducedBb.ymax - reducedBb.ymin} vs full ${fullBb.ymax - fullBb.ymin}`
  );
});

test("drawer() defaults to all lengths when the parameter is omitted (back-compat)", async () => {
  const { stl: withParam } = await renderScad(`${INCLUDES}\ndrawer("M3", "yes", ["x4","x5","x6","x8","x10","x12","x14","x16","x18","x20","x25"]);`, { withFont: true });
  const { stl: withoutParam } = await renderScad(`${INCLUDES}\ndrawer("M3", "yes");`, { withFont: true });
  assertEqual(withParam.length, withoutParam.length);
});

test("each side wall has a notch that's open toward the back but solid (blind) near the front, for the cabinet's rail to engage and stop against", async () => {
  const { echoes } = await renderScad(`
    ${INCLUDES}
    dw = drawer_width(5);
    echo(dw, H / 2);
    cube(1);
  `);
  // Probe at the notch's own mid-height (H/2), echoed rather than
  // hardcoded - the notch moves with H, and a stale z would sample solid
  // wall above or below it and report the opposite of the truth.
  const [dw, notchMidZ] = echoes;

  const probeAt = (x0, y0) => `
    ${INCLUDES}
    intersection() {
      drawer("M3", "yes");
      translate([${x0}, ${y0}, ${notchMidZ - 0.5}]) cube([1, 1, 1]);
    }
  `;
  async function vertexCountOrEmpty(source) {
    try {
      const { stl } = await renderScad(source, { withFont: true });
      return [...stl.matchAll(/vertex/g)].length;
    } catch (e) {
      return 0;
    }
  }

  // Left wall: open (notched) toward the back, solid in the short
  // NOTCH_STOP_MARGIN block at the very front (y < 2).
  const leftOpen = await vertexCountOrEmpty(probeAt(0.5, 50));
  const leftSolid = await vertexCountOrEmpty(probeAt(0.5, 0.5));
  assert(leftOpen === 0, "expected the left wall's notch to be open (cut) well past the stop margin");
  assert(leftSolid > 0, "expected the left wall to be solid (blind) in the stop block at the drawer's front");

  // Right wall: mirrored.
  const rightOpen = await vertexCountOrEmpty(probeAt(dw - 1.5, 50));
  const rightSolid = await vertexCountOrEmpty(probeAt(dw - 1.5, 0.5));
  assert(rightOpen === 0, "expected the right wall's notch to be open (cut) well past the stop margin");
  assert(rightSolid > 0, "expected the right wall to be solid (blind) in the stop block at the drawer's front");
});

run();
