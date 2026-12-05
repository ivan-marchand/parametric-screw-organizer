// Instant, pure-JS live preview: draws a simple 2D top-down schematic of
// the resulting drawer grid (rows x cols) and how many drawers will be
// generated, reacting immediately to checkbox changes - no OpenSCAD render
// involved (that takes ~1-2 min; this is just arithmetic + canvas drawing).
//
// The grid math (MAX_COLS, grid_rows/grid_cols) and the width/depth
// formulas (drawer_width/drawer_depth) are a deliberate JS port of
// lib/drawer.scad and lib/constants.scad's own functions - must stay in
// sync with those, same trade-off as worker.js's ALL_LENGTHS duplication.
const CW = 34.0, CD = 32.0, DIV = 1.2, SIDE = 4.0, FRONT = 2.0, BACK = 1.6;
const MAX_COLS = 5;

// Exported (not just used internally) so tests/schematic.test.mjs can
// verify these stay in sync with lib/drawer.scad's/lib/constants.scad's
// own functions, which they're a deliberate port of.
export function drawerWidth(cols) {
  return 2 * SIDE + cols * CW + (cols - 1) * DIV;
}
export function drawerDepth(rows) {
  return FRONT + rows * CD + (rows - 1) * DIV + BACK;
}
export function gridRows(selectionWeight) {
  return selectionWeight <= MAX_COLS ? 1 : selectionWeight <= 2 * MAX_COLS ? 2 : 3;
}
export function gridCols(selectionWeight, rows) {
  return Math.ceil(selectionWeight / rows);
}

export function renderSchematic(canvas, captionEl, selectedNames, selectedLengthsCount) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  if (selectedNames.length === 0) {
    captionEl.textContent = "Select at least one screw size to preview the layout.";
    return;
  }
  if (selectedLengthsCount === 0) {
    captionEl.textContent = "Select at least one length to preview the layout.";
    return;
  }

  const weight = selectedLengthsCount + 4; // +4 for washers(2) + nuts(2), always included
  const rows = gridRows(weight);
  const cols = gridCols(weight, rows);
  const drawerW = drawerWidth(cols);
  const drawerD = drawerDepth(rows);

  const n = selectedNames.length;
  const margin = 10;
  const gap = 8;
  const availW = W - 2 * margin;
  const availH = H - 2 * margin - (n - 1) * gap;
  const scale = Math.min(availW / drawerW, availH / (n * drawerD));

  const boxW = drawerW * scale;
  const boxH = drawerD * scale;
  const x0 = margin + (availW - boxW) / 2;

  ctx.font = "12px system-ui, sans-serif";
  ctx.textBaseline = "middle";
  for (let i = 0; i < n; i++) {
    const y0 = margin + i * (boxH + gap);

    ctx.fillStyle = "#fde4c8";
    ctx.strokeStyle = "#b5651d";
    ctx.lineWidth = 1.5;
    ctx.fillRect(x0, y0, boxW, boxH);
    ctx.strokeRect(x0, y0, boxW, boxH);

    ctx.strokeStyle = "#d8a876";
    ctx.lineWidth = 1;
    for (let c = 1; c < cols; c++) {
      const x = x0 + (boxW * c) / cols;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y0 + boxH);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const y = y0 + (boxH * r) / rows;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + boxW, y);
      ctx.stroke();
    }

    ctx.fillStyle = "#5a3418";
    ctx.fillText(selectedNames[i], x0 + 4, y0 + 11);
  }

  captionEl.textContent =
    `${n} drawer${n === 1 ? "" : "s"}, each ${rows} row${rows === 1 ? "" : "s"} x ${cols} col${cols === 1 ? "" : "s"} ` +
    `(~${drawerW.toFixed(0)}mm x ${drawerD.toFixed(0)}mm per drawer).`;
}
