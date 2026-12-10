// Instant, pure-JS live preview: draws a top-down schematic of the drawer
// grid - every compartment, labelled, at true relative scale - plus a
// small stack showing how many drawers come out. Reacts immediately to
// checkbox changes, with no OpenSCAD render involved (that takes ~1-2 min;
// this is just arithmetic + canvas drawing).
//
// The grid math (MAX_COLS, grid_rows/grid_cols, the first-fit-decreasing
// packing) and the width/depth formulas (drawer_width/drawer_depth) are a
// deliberate JS port of lib/drawer.scad and lib/constants.scad's own
// functions - they must stay in sync with those, same trade-off as
// worker.js's ALL_LENGTHS duplication. tests/schematic.test.mjs compares
// both sides across every selection to catch drift.
const CW = 34.0, CD = 32.0, DIV = 1.2, SIDE = 4.0, FRONT = 2.0, BACK = 1.6;
const MAX_COLS = 5;
// A floor as well as a cap: a one-column drawer is narrower than the
// depth gauge on its own front face. See lib/drawer.scad's MIN_COLS.
const MIN_COLS = 2;
const EXTRA_SPAN = 2; // columns per washers/nuts compartment

// Must match lib/drawer.scad's own lists and order: the packing walks them
// in this order, so a different order here would put compartments in
// different places than the model actually generates.
export const ALL_LENGTHS = ["x4", "x5", "x6", "x8", "x10", "x12", "x14", "x16", "x18", "x20", "x25"];
export const ALL_EXTRAS = [" WASHERS", " NUTS"];

// Exported (not just used internally) so tests/schematic.test.mjs can
// verify these stay in sync with lib/drawer.scad's/lib/constants.scad's
// own functions, which they're a deliberate port of.
export function drawerWidth(cols) {
  return 2 * SIDE + cols * CW + (cols - 1) * DIV;
}
export function drawerDepth(rows) {
  return FRONT + rows * CD + (rows - 1) * DIV + BACK;
}
// Ported from lib/drawer.scad's selection_weight(): one column per
// selected length, EXTRA_SPAN per selected extra, floored at MIN_COLS.
//
// Derived by summing itemsFor()'s spans rather than counting the
// arguments, so the weight cannot disagree with the compartments it is
// supposed to account for. Counting arguments is what this did first,
// and it diverged from SCAD for any input containing a value not in
// ALL_LENGTHS - SCAD filters before counting, JS did not. Four lengths
// where one was unknown gave a 147.6mm drawer here against 112.4mm
// there: a preview confidently reporting the wrong size. Unreachable
// through the page, which builds its lists from the same constants, but
// it is exactly the drift these ports are tested against, and the sync
// test could never have caught it because it only passes valid subsets.
export function selectionWeight(lengths, extras) {
  return itemsFor(lengths, extras).reduce((total, [, span]) => total + span, 0);
}
export function gridRows(selectionWeight) {
  return selectionWeight <= MAX_COLS ? 1 : selectionWeight <= 2 * MAX_COLS ? 2 : 3;
}
export function gridCols(selectionWeight, rows) {
  return Math.ceil(selectionWeight / rows);
}
export function colWidth(span) {
  return span * CW + (span - 1) * DIV;
}

// Port of lib/drawer.scad's items_for(): extras first (weight EXTRA_SPAN),
// then lengths (weight 1), each in its own canonical order. The ordering
// is what makes the packing below first-fit-DECREASING rather than just
// first-fit, so it is not cosmetic.
export function itemsFor(lengths, extras) {
  const base = [
    ...ALL_EXTRAS.filter((e) => extras.includes(e)).map((e) => [e, EXTRA_SPAN]),
    ...ALL_LENGTHS.filter((s) => lengths.includes(s)).map((s) => [s, 1]),
  ];
  // A lone item spans the whole minimum-width row - see lib/drawer.scad.
  return base.length === 1 && base[0][1] < MIN_COLS ? [[base[0][0], MIN_COLS]] : base;
}

// Port of lib/drawer.scad's pack_rows()/_ffd_pack()/_first_fitting_row():
// each item goes into the first row with room for it. Throws on an
// under-provisioned grid for the same reason the SCAD side asserts -
// silently dropping a compartment would make the preview lie.
export function packRows(items, rowsCount, cap) {
  const rows = Array.from({ length: rowsCount }, () => []);
  const weights = new Array(rowsCount).fill(0);
  for (const item of items) {
    const target = weights.findIndex((w) => w + item[1] <= cap);
    if (target < 0) throw new Error(`no row has room for an item of weight ${item[1]} at cap ${cap}`);
    rows[target].push(item);
    weights[target] += item[1];
  }
  return rows;
}

// The full layout for one drawer: the packed rows plus the drawer's own
// outer footprint, so callers don't have to re-derive either.
export function drawerLayout(lengths, extras) {
  const weight = selectionWeight(lengths, extras);
  if (weight === 0) return null;
  const rows = gridRows(weight);
  const cols = gridCols(weight, rows);
  return {
    rows: packRows(itemsFor(lengths, extras), rows, cols),
    cols,
    width: drawerWidth(cols),
    depth: drawerDepth(rows),
  };
}

const INK = "#5a3418";
const EDGE = "#b5651d";
const BODY = "#fde4c8";
const EXTRA_BODY = "#f6cba4"; // washers/nuts, tinted so they read as different
const HAIRLINE = "#d8a876";
const MUTED = "#8a6a4a";
const FONT = "system-ui, -apple-system, Segoe UI, sans-serif";

// Shrinks the font until the label fits, then truncates as a last resort -
// a label silently overflowing its own compartment would misrepresent
// which cell it belongs to.
function fitText(ctx, text, maxW, startSize, minSize = 7) {
  for (let size = startSize; size >= minSize; size--) {
    ctx.font = `${size}px ${FONT}`;
    if (ctx.measureText(text).width <= maxW) return true;
  }
  ctx.font = `${minSize}px ${FONT}`;
  if (ctx.measureText(text).width <= maxW) return true;
  return false;
}

// The drawer's front - the face with the size label and the depth gauge,
// and the end the compartment rows count from. Drawn as a solid bar along
// the bottom edge with the word FRONT beneath it, since "which end is the
// handle" is not recoverable from a top-down rectangle otherwise.
// `yEdge` is the bottom edge of the box it belongs to; the bar hangs just
// below it.
function drawFrontMarker(ctx, x, yEdge, w, { withLabel }) {
  ctx.fillStyle = EDGE;
  ctx.fillRect(x, yEdge, w, 3);
  if (withLabel) {
    ctx.fillStyle = MUTED;
    ctx.font = `11px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("FRONT (label + depth gauge)", x + w / 2, yEdge + 5);
    ctx.textAlign = "left";
  }
}

// Drawn as a plan view FROM ABOVE - what you see looking down into the
// open drawer sitting on the bench with its handle toward you.
//
// That means model +y (toward the drawer's back) has to run UP the
// canvas, which is the opposite of the canvas's own downward y axis. The
// row order is flipped here to achieve it: row 0 is the front row, so it
// is drawn at the BOTTOM. Mapping model y straight onto canvas y instead
// (the obvious thing, and what this did at first) silently mirrors the
// drawer - a view from BELOW - which swaps left and right relative to the
// real part while still looking perfectly plausible.
function drawBigGrid(ctx, area, layout) {
  const { rows, width, depth } = layout;
  // Leave room below the drawer for the front marker and its caption.
  const footroom = 22;
  const scale = Math.min(area.w / width, (area.h - footroom) / depth);
  const boxW = width * scale, boxH = depth * scale;
  const x0 = area.x + (area.w - boxW) / 2;
  const y0 = area.y;

  ctx.fillStyle = BODY;
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.5;
  ctx.fillRect(x0, y0, boxW, boxH);
  ctx.strokeRect(x0, y0, boxW, boxH);

  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  for (let ri = 0; ri < rows.length; ri++) {
    // depth - (model y of this row's far edge), so row 0 lands at the bottom.
    const cellY = y0 + (depth - FRONT - CD - ri * (CD + DIV)) * scale;
    const cellH = CD * scale;
    let mmX = SIDE;
    for (const [label, span] of rows[ri]) {
      const cellW = colWidth(span) * scale;
      const cellX = x0 + mmX * scale;

      ctx.fillStyle = span >= EXTRA_SPAN ? EXTRA_BODY : BODY;
      ctx.fillRect(cellX, cellY, cellW, cellH);
      ctx.strokeStyle = HAIRLINE;
      ctx.lineWidth = 1;
      ctx.strokeRect(cellX, cellY, cellW, cellH);

      const text = label.trim();
      ctx.fillStyle = INK;
      if (fitText(ctx, text, cellW - 6, 13)) {
        ctx.fillText(text, cellX + cellW / 2, cellY + cellH / 2);
      }
      mmX += colWidth(span) + DIV;
    }
  }
  ctx.textAlign = "left";
  drawFrontMarker(ctx, x0, y0 + boxH, boxW, { withLabel: true });
}

function drawStack(ctx, area, names, layout) {
  const gap = 6;
  const aspect = layout.depth / layout.width;
  const n = names.length;
  const boxW = Math.min(area.w, (area.h - (n - 1) * gap) / (n * aspect));
  const boxH = boxW * aspect;
  const x0 = area.x;

  ctx.textBaseline = "middle";
  for (let i = 0; i < n; i++) {
    const y0 = area.y + i * (boxH + gap);
    ctx.fillStyle = BODY;
    ctx.strokeStyle = EDGE;
    ctx.lineWidth = 1.2;
    ctx.fillRect(x0, y0, boxW, boxH);
    ctx.strokeRect(x0, y0, boxW, boxH);
    // Same front convention as the big grid, so the two read together:
    // front edge at the bottom, because this is a view from above.
    ctx.fillStyle = EDGE;
    ctx.fillRect(x0, y0 + boxH - 2.5, boxW, 2.5);

    ctx.fillStyle = INK;
    if (fitText(ctx, names[i], boxW - 8, 12)) {
      ctx.fillText(names[i], x0 + 5, y0 + boxH / 2 + 1);
    }
  }
}

export function renderSchematic(canvas, captionEl, selectedNames, selectedLengths, selectedExtras) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = "left";

  if (selectedNames.length === 0) {
    captionEl.textContent = "Select at least one screw size to preview the layout.";
    return;
  }
  const layout = drawerLayout(selectedLengths, selectedExtras);
  if (layout === null) {
    captionEl.textContent = "Select at least one length, or washers/nuts, to preview the layout.";
    return;
  }

  const margin = 12;
  const headingH = 15;
  const stackW = 86;
  const colGap = 18;

  ctx.fillStyle = MUTED;
  ctx.font = `11px ${FONT}`;
  ctx.textBaseline = "top";
  ctx.fillText("Every drawer (from above)", margin, margin);
  ctx.fillText(`Drawers (${selectedNames.length})`, W - margin - stackW, margin);

  const bodyY = margin + headingH;
  const bodyH = H - bodyY - margin;
  drawBigGrid(ctx, { x: margin, y: bodyY, w: W - 2 * margin - stackW - colGap, h: bodyH }, layout);
  drawStack(ctx, { x: W - margin - stackW, y: bodyY, w: stackW, h: bodyH }, selectedNames, layout);

  const n = selectedNames.length;
  const compartments = layout.rows.reduce((sum, row) => sum + row.length, 0);
  captionEl.textContent =
    `${n} drawer${n === 1 ? "" : "s"} (${selectedNames.join(", ")}), ` +
    `${compartments} compartment${compartments === 1 ? "" : "s"} each, ` +
    `~${layout.width.toFixed(0)}mm wide x ${layout.depth.toFixed(0)}mm deep.`;
}
