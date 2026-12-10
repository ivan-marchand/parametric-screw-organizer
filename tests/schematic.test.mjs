// schematic.js ports lib/drawer.scad's/lib/constants.scad's grid math to
// JS so the page's live preview (schematic.js) can compute the resulting
// grid instantly, without an OpenSCAD render. This guards against that
// port silently drifting from the real SCAD functions - if either side's
// formula changes without the other, the live preview would lie about
// what Generate actually produces.
import { renderScad, test, assert, assertEqual, assertClose, run } from "./harness.mjs";
import { gridRows, gridCols, selectionWeight, drawerWidth, drawerDepth, drawerLayout } from "../schematic.js";

const INCLUDES = `
  include </lib/constants.scad>
  include </lib/drawer.scad>
`;
const ALL_LENGTHS = ["x4", "x5", "x6", "x8", "x10", "x12", "x14", "x16", "x18", "x20", "x25"];
const EXTRA_SETS = [[], [" WASHERS"], [" NUTS"], [" WASHERS", " NUTS"]];

test("schematic.js's grid math matches lib/drawer.scad's across every lengths x washers/nuts selection", async () => {
  // Every combination in ONE render: each is only an echo of two numbers,
  // and a separate wasm instance per combination would turn a few seconds
  // into several minutes for no extra coverage.
  const combos = [];
  for (const extras of EXTRA_SETS) {
    // Selecting nothing at all has no compartments and is rejected by
    // drawer(), so there's no grid for the two sides to agree about.
    for (let n = extras.length === 0 ? 1 : 0; n <= ALL_LENGTHS.length; n++) {
      combos.push([ALL_LENGTHS.slice(0, n), extras]);
    }
  }
  const src =
    INCLUDES +
    combos
      .map(([ls, es]) => {
        const args = `${JSON.stringify(ls)}, ${JSON.stringify(es)}`;
        return `echo(grid_rows(${args}), grid_cols(${args}));`;
      })
      .join("\n") +
    "\ncube(1);";
  const { echoes } = await renderScad(src);
  assertEqual(echoes.length, combos.length * 2);

  for (let i = 0; i < combos.length; i++) {
    const [ls, es] = combos[i];
    const weight = selectionWeight(ls, es);
    const jsRows = gridRows(weight);
    const jsCols = gridCols(weight, jsRows);
    // Compared as one labelled string so a mismatch names the selection
    // that disagreed, not just the two numbers.
    const label = `${ls.length} lengths + ${es.length} extras`;
    assertEqual(`${label}: ${jsRows}x${jsCols}`, `${label}: ${echoes[i * 2]}x${echoes[i * 2 + 1]}`);
  }
});

test("schematic.js packs compartments into exactly the rows lib/drawer.scad's build_rows() does", async () => {
  // The preview now names every compartment and draws it at its real
  // position, so agreeing on the row/column COUNT is no longer enough -
  // the two sides have to agree on which item lands where. A drifted port
  // would draw a confident, wrong map of the drawer.
  //
  // Encoded with | and / rather than echoed as a nested list because the
  // harness's echo parser splits on commas, which a list of [label, span]
  // pairs is full of.
  const JOINERS = `
    function join_items(row, i = 0) =
      i >= len(row) ? "" : str(row[i][0], "=", row[i][1], i == len(row) - 1 ? "" : "|", join_items(row, i + 1));
    function join_rows(rows, i = 0) =
      i >= len(rows) ? "" : str(join_items(rows[i]), i == len(rows) - 1 ? "" : "/", join_rows(rows, i + 1));
  `;
  const combos = [];
  for (const extras of EXTRA_SETS) {
    for (let n = extras.length === 0 ? 1 : 0; n <= ALL_LENGTHS.length; n++) {
      combos.push([ALL_LENGTHS.slice(0, n), extras]);
    }
  }
  const src =
    INCLUDES + JOINERS +
    combos.map(([ls, es]) => `echo(join_rows(build_rows(${JSON.stringify(ls)}, ${JSON.stringify(es)})));`).join("\n") +
    "\ncube(1);";
  const { echoes } = await renderScad(src);
  assertEqual(echoes.length, combos.length);

  for (let i = 0; i < combos.length; i++) {
    const [ls, es] = combos[i];
    const layout = drawerLayout(ls, es);
    const jsEncoded = layout.rows.map((row) => row.map(([label, span]) => `${label}=${span}`).join("|")).join("/");
    const label = `${ls.length} lengths + ${es.length} extras`;
    assertEqual(`${label}: ${jsEncoded}`, `${label}: ${echoes[i]}`);
  }
});

test("an unrecognised length does not inflate the grid - JS filters before counting, like SCAD does", async () => {
  // Caught in review. selectionWeight() counted its ARGUMENTS while
  // lib/drawer.scad counts what survives selected_lengths_in_order(), so
  // any value outside ALL_LENGTHS made the two disagree: three real
  // lengths plus one unknown gave a 147.6mm drawer in JS against 112.4mm
  // in SCAD - a preview confidently reporting the wrong size.
  //
  // The page cannot produce such a list today, since it builds one from
  // the same constants. This exists because the sync test above walks
  // only valid subsets and so could never have caught it, which is the
  // drift these two ports are supposed to be guarded against.
  const lengths = ["x4", "x5", "x6", "x99"];
  const { echoes } = await renderScad(`
    ${INCLUDES}
    L = ${JSON.stringify(lengths)};
    echo(grid_rows(L, []), grid_cols(L, []), drawer_width(grid_cols(L, [])));
    cube(1);
  `);
  const [scadRows, scadCols, scadWidth] = echoes;
  const layout = drawerLayout(lengths, []);
  assertEqual(layout.cols, scadCols);
  assertEqual(layout.rows.length, scadRows);
  assertClose(layout.width, scadWidth, 1e-9);
  // The unknown entry contributes no compartment, and the grid is sized
  // for the three that survive - not for four.
  const items = layout.rows.flat();
  assertEqual(items.length, 3);
  assertEqual(items.map(([label]) => label).join(","), "x4,x5,x6");
  const spanSum = items.reduce((n, [, span]) => n + span, 0);
  assertEqual(spanSum, layout.cols * layout.rows.length);
});

test("drawerLayout reports no layout at all when nothing is selected", () => {
  // The caller uses this to show "select something" rather than drawing an
  // empty box - and drawer() asserts on the same case, so a layout here
  // would promise a drawer the model refuses to generate.
  assertEqual(drawerLayout([], []), null);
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
