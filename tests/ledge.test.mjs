import { renderScad, bboxOf, test, assertClose, run } from "./harness.mjs";

test("ledge_wedge bbox matches the 45-degree profile exactly", async () => {
  const { stl } = await renderScad(`
    include </lib/constants.scad>
    include </lib/ledge.scad>
    ledge_wedge(10, 20, 19.6);
  `);
  const bb = bboxOf(stl);
  assertClose(bb.xmin, 0, 1e-6);
  assertClose(bb.xmax, 10, 1e-6);
  assertClose(bb.ymin, 20, 1e-6);
  assertClose(bb.ymax, 28, 1e-6); // y0=20, +TAB=8
  assertClose(bb.zmin, 10.6, 1e-6); // top_z-1-TAB
  assertClose(bb.zmax, 19.6, 1e-6); // top_z
});

run();
