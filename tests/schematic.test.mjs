// schematic.js ports lib/drawer.scad's/lib/constants.scad's grid math to
// JS so the page's live preview (schematic.js) can compute the resulting
// grid instantly, without an OpenSCAD render. This guards against that
// port silently drifting from the real SCAD functions - if either side's
// formula changes without the other, the live preview would lie about
// what Generate actually produces.
import { renderScad, test, assertEqual, assertClose, run } from "./harness.mjs";
import { gridRows, gridCols, drawerWidth, drawerDepth } from "../schematic.js";

const INCLUDES = `
  include </lib/constants.scad>
  include </lib/drawer.scad>
`;
const ALL_LENGTHS = ["x4", "x5", "x6", "x8", "x10", "x12", "x14", "x16", "x18", "x20", "x25"];

test("schematic.js's grid math matches lib/drawer.scad's for every selection size from 1 to 11 lengths", async () => {
  for (let n = 1; n <= ALL_LENGTHS.length; n++) {
    const subset = ALL_LENGTHS.slice(0, n);
    const { echoes } = await renderScad(`
      ${INCLUDES}
      echo(grid_rows(${JSON.stringify(subset)}), grid_cols(${JSON.stringify(subset)}));
      cube(1);
    `);
    const [scadRows, scadCols] = echoes;
    const weight = n + 4;
    const jsRows = gridRows(weight);
    const jsCols = gridCols(weight, jsRows);
    assertEqual(jsRows, scadRows);
    assertEqual(jsCols, scadCols);
  }
});

test("schematic.js's drawerWidth/drawerDepth match lib/constants.scad's for a range of grid sizes", async () => {
  for (const [cols, rows] of [[1, 1], [3, 2], [5, 3], [4, 2]]) {
    const { echoes } = await renderScad(`
      ${INCLUDES}
      echo(drawer_width(${cols}), drawer_depth(${rows}));
      cube(1);
    `);
    const [scadW, scadD] = echoes;
    assertClose(drawerWidth(cols), scadW, 1e-9);
    assertClose(drawerDepth(rows), scadD, 1e-9);
  }
});

run();
