import { renderScad, bboxOf, test, assert, assertClose, assertNoManifoldWarnings, run } from "./harness.mjs";

const INCLUDES = `
  include </lib/constants.scad>
  include </lib/cabinet.scad>
`;

test("cabinet height scales with the number of selected sizes", async () => {
  for (const names of [["M3"], ["M2", "M3", "M4"], ["M1.6", "M2", "M2.5", "M3", "M4", "M5"]]) {
    const namesLit = JSON.stringify(names);
    const { stl, warnings, echoes } = await renderScad(`
      ${INCLUDES}
      n = ${names.length};
      ow = drawer_width(5) + 2*CLR_X;
      oh = H + CLR_Z;
      echo(ow + 2*CAB_WALL, 2*CAB_WALL + n*oh);
      cabinet(${namesLit});
    `, { render: true });
    assertNoManifoldWarnings(warnings);
    const [expectedCw, expectedCh] = echoes;
    const bb = bboxOf(stl);
    assertClose(bb.xmax - bb.xmin, expectedCw, 1e-3);
    assertClose(bb.zmax - bb.zmin, expectedCh, 1e-3);
  }
});

test("cabinet bay width/depth follow the given w/d, not a fixed size", async () => {
  const { stl, warnings, echoes } = await renderScad(`
    ${INCLUDES}
    n = 1;
    w = 100.0;
    d = 80.0;
    ow = w + 2*CLR_X;
    oh = H + CLR_Z;
    echo(ow + 2*CAB_WALL, 2*CAB_WALL + n*oh, d + 0.4);
    cabinet(["M3"], w, d);
  `, { render: true });
  assertNoManifoldWarnings(warnings);
  const [expectedCw, expectedCh, expectedCd] = echoes;
  const bb = bboxOf(stl);
  assertClose(bb.xmax - bb.xmin, expectedCw, 1e-3);
  assertClose(bb.zmax - bb.zmin, expectedCh, 1e-3);
  assertClose(bb.ymax - bb.ymin, expectedCd, 1e-3);
});

test("the back is fully open - no back wall or lip left anywhere across the bay", async () => {
  // The drawer is stopped at the front by its own notch meeting the
  // rail's tip, so nothing is needed at the back. A thin skin at the
  // very back of the bay's interior should be completely empty.
  const { echoes } = await renderScad(`
    ${INCLUDES}
    w = drawer_width(5);
    d = drawer_depth(3);
    cd = d + 0.4;
    ow = w + 2*CLR_X;
    echo(ow, cd, CAB_WALL, RAIL_PROTRUSION, H);
    cube(1);
  `);
  const [ow, cd, cabWall, railProtrusion, h] = echoes;

  // Probe between the two side rails (which do legitimately run to the
  // back face) - that middle span is what "the back is open" means.
  const x0 = cabWall + railProtrusion + 1;
  const spanX = ow - 2 * railProtrusion - 2;
  const src = `
    ${INCLUDES}
    intersection() {
      cabinet(["M3"], drawer_width(5), drawer_depth(3));
      translate([${x0}, ${cd - 0.5}, ${cabWall + 1}]) cube([${spanX}, 1, ${h - 2}]);
    }
  `;
  let count = 0;
  try {
    const { stl } = await renderScad(src);
    count = [...stl.matchAll(/vertex/g)].length;
  } catch (e) {
    count = 0;
  }
  assert(count === 0, "expected the back of the bay to be completely open (no wall, no lip)");
});

test("stacked bays share one opening - no shelf between them", async () => {
  // Two bays stacked: the band where a shelf used to sit (right at the
  // boundary between bay 0 and bay 1) should now be open, so the two
  // drawers stack with only CLR_Z between them rather than a shelf's
  // thickness.
  const { echoes } = await renderScad(`
    ${INCLUDES}
    w = drawer_width(5);
    ow = w + 2*CLR_X;
    oh = H + CLR_Z;
    boundaryZ = CAB_WALL + oh; // top of bay 0 / bottom of bay 1
    echo(ow, CAB_WALL, boundaryZ);
    cube(1);
  `);
  const [ow, cabWall, boundaryZ] = echoes;

  const src = `
    ${INCLUDES}
    intersection() {
      cabinet(["M2", "M3"], drawer_width(5), drawer_depth(3));
      translate([${cabWall + 1}, 30, ${boundaryZ - 0.2}]) cube([${ow - 2}, 20, 0.4]);
    }
  `;
  let count = 0;
  try {
    const { stl } = await renderScad(src);
    count = [...stl.matchAll(/vertex/g)].length;
  } catch (e) {
    count = 0;
  }
  assert(count === 0, "expected no shelf material between stacked bays");
});

test("each bay has a side rail (left and right) at the drawer-notch height, starting where the notch opens", async () => {
  const { echoes } = await renderScad(`
    ${INCLUDES}
    w = drawer_width(5);
    d = drawer_depth(3);
    cd = d + 0.4;
    ow = w + 2*CLR_X;
    echo(cd, ow, CAB_WALL, RAIL_PROTRUSION, NOTCH_H, NOTCH_STOP_MARGIN, H / 2);
    cube(1);
  `);
  const [cd, ow, cabWall, railProtrusion, notchH, stopMargin, halfH] = echoes;
  const railZ = cabWall + halfH; // bay 0's z origin + the drawer's mid-height

  const probeAt = (x0, y0, zLocal) => `
    ${INCLUDES}
    intersection() {
      cabinet(["M3"], drawer_width(5), drawer_depth(3));
      translate([${x0}, ${y0}, ${zLocal}]) cube([1, 1, 1]);
    }
  `;
  async function vertexCountOrEmpty(source) {
    try {
      const { stl } = await renderScad(source);
      return [...stl.matchAll(/vertex/g)].length;
    } catch (e) {
      return 0;
    }
  }

  // Left rail present mid-depth at the notch height...
  const leftRail = await vertexCountOrEmpty(probeAt(cabWall + 0.5, cd / 2, railZ - 0.5));
  assert(leftRail > 0, "expected the left rail to be solid at the notch height");
  // ...absent just above its own height (bay interior is open there)...
  const aboveRail = await vertexCountOrEmpty(probeAt(cabWall + 0.5, cd / 2, railZ + notchH));
  assert(aboveRail === 0, "expected the bay interior to be open just above the rail");
  // ...and absent in front of where the notch opens, so the drawer's
  // solid front block has somewhere to go and can seat flush.
  const aheadOfRail = await vertexCountOrEmpty(probeAt(cabWall + 0.5, stopMargin - 2, railZ - 0.5));
  assert(aheadOfRail === 0, "expected no rail ahead of NOTCH_STOP_MARGIN, so the drawer can seat flush");

  // Right rail mirrored.
  const rightRail = await vertexCountOrEmpty(probeAt(cabWall + ow - railProtrusion + 0.5, cd / 2, railZ - 0.5));
  assert(rightRail > 0, "expected the right rail to be solid at the notch height");
});

test("the underside has four bumper recesses, cut only partway into the floor", async () => {
  const { echoes } = await renderScad(`
    ${INCLUDES}
    w = drawer_width(5);
    d = drawer_depth(3);
    cd = d + 0.4;
    cw = w + 2*CLR_X + 2*CAB_WALL;
    echo(cw, cd, BUMPER_INSET, BUMPER_RECESS_H);
    cube(1);
  `);
  const [cw, cd, inset, recessH] = echoes;

  const probeAt = (x0, y0, z0) => `
    ${INCLUDES}
    intersection() {
      cabinet(["M3"], drawer_width(5), drawer_depth(3));
      translate([${x0 - 0.5}, ${y0 - 0.5}, ${z0}]) cube([1, 1, 0.3]);
    }
  `;
  async function vertexCountOrEmpty(source) {
    try {
      const { stl } = await renderScad(source);
      return [...stl.matchAll(/vertex/g)].length;
    } catch (e) {
      return 0;
    }
  }

  const corners = [[inset, inset], [cw - inset, inset], [inset, cd - inset], [cw - inset, cd - inset]];
  for (const [bx, by] of corners) {
    const inRecess = await vertexCountOrEmpty(probeAt(bx, by, 0.3));
    assert(inRecess === 0, `expected a bumper recess (no material) at the underside corner ${bx},${by}`);
  }

  // The recess must not go through the floor - there has to be solid
  // cabinet left above it, or the bumper would sit in a hole.
  const aboveRecess = await vertexCountOrEmpty(probeAt(corners[0][0], corners[0][1], recessH + 0.4));
  assert(aboveRecess > 0, "expected solid floor above the bumper recess, not a through-hole");
});

run();
