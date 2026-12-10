// Compartment layout: each row is a list of [label_suffix, span] pairs,
// front to back. The full row label is str(name, suffix) - e.g. name="M3",
// suffix="x4" -> "M3x4"; suffix=" WASHERS" -> "M3 WASHERS" (leading space is
// part of the suffix itself). Must match tools/generate_text_metrics.mjs's
// ROW_TEMPLATES exactly, since every label here must already have a
// precomputed entry in lib/text_metrics_table.scad.
//
// Lengths AND the washers/nuts compartments are all user-selectable (one
// shared list each, applied to every drawer size). The drawer's own grid
// (rows x columns) is sized to fit exactly what's selected - no fixed
// oversized grid with empty leftover slots - using a "minimize rows, cap
// at 5 columns" strategy: use 1 row if everything fits in <=5 columns,
// only adding a 2nd/3rd row once more space is needed. Both the drawer's
// width (lib/constants.scad's drawer_width()) and depth (drawer_depth())
// are derived from this same grid, so the whole drawer shrinks or grows
// with the selection instead of just its compartments.
ALL_LENGTHS = ["x4", "x5", "x6", "x8", "x10", "x12", "x14", "x16", "x18", "x20", "x25"];
// Washers and nuts were unconditional at first, costing every drawer four
// columns whether or not its owner had any. They're selected the same way
// lengths are, by passing a subset of this list. The leading space is part
// of the label itself ("M3" + " WASHERS"), and both strings must have a
// precomputed entry in lib/text_metrics_table.scad.
ALL_EXTRAS = [" WASHERS", " NUTS"];
EXTRA_SPAN = 2; // columns each - washers and nuts are bulkier than screws
MAX_COLS = 5;
// ...and a floor, which exists for a physical reason rather than a
// cosmetic one. A one-column drawer is drawer_width(1) = 42mm, but the
// depth gauge on its front face is pocket_depth + 34mm long - 43.85mm for
// M5 - and the gauge is centred on the drawer's width, so it overhung
// BOTH side walls by ~0.9mm and hung in mid-air. Two columns (77.2mm)
// clears the longest gauge comfortably. It also stops a single-length
// selection producing a near-cube with an oversized handle on it.
MIN_COLS = 2;

function selected_lengths_in_order(selected) =
  [for (s = ALL_LENGTHS) if (is_num(search([s], selected, 1, 0)[0])) s];

function selected_extras_in_order(selected) =
  [for (e = ALL_EXTRAS) if (is_num(search([e], selected, 1, 0)[0])) e];

// Total column-weight to pack: one unit per selected length, plus
// EXTRA_SPAN per selected extra.
function raw_weight(lengths, extras) =
  len(selected_lengths_in_order(lengths)) + EXTRA_SPAN * len(selected_extras_in_order(extras));

// ...then floored at MIN_COLS. Zero stays zero: "nothing selected" has to
// stay distinguishable from "one thing selected", because drawer() rejects
// the former and this is what it asks.
function selection_weight(lengths, extras = ALL_EXTRAS) =
  let(w = raw_weight(lengths, extras))
  w == 0 ? 0 : max(w, MIN_COLS);

function grid_rows(lengths, extras = ALL_EXTRAS) =
  let(t = selection_weight(lengths, extras))
  t <= MAX_COLS ? 1 : t <= 2 * MAX_COLS ? 2 : 3;

function grid_cols(lengths, extras = ALL_EXTRAS) =
  ceil(selection_weight(lengths, extras) / grid_rows(lengths, extras));

// Washers/nuts (weight EXTRA_SPAN) first, then lengths (weight 1,
// ascending) - i.e. descending by weight, stable. Needed for
// first-fit-decreasing below: a naive left-to-right fill (lengths, then
// washers, then nuts) can need MORE rows than grid_rows() predicts
// whenever washers+nuts (2+2=4) can't both land in the row
// grid_rows()/grid_cols() assumed they would (e.g. 2 lengths selected:
// total weight 6 packs "evenly" into 2 rows of 3 only if washers and nuts
// land in *different* rows, paired with a length each - left-to-right
// order instead piles both into the same row and overflows into a 3rd row,
// silently clipping compartments outside the drawer's own depth).
// First-fit-decreasing avoids this: placing the weight-2 items first, each
// into the first row with room, always succeeds within grid_rows() rows
// for this project's item weights (only 1s and at most two 2s - the
// argument held when both extras were mandatory and still holds for the
// zero- and one-extra cases, which are strictly easier to pack; every
// combination is checked in tests/drawer.test.mjs).
// The lone item is widened to MIN_COLS rather than left at span 1 beside
// an empty column: selection_weight() has already floored the grid at
// MIN_COLS, so a span-1 item would leave a column's worth of solid
// material with no compartment cut out of it. A lone WASHERS or NUTS
// already spans EXTRA_SPAN (== MIN_COLS) and is untouched.
function items_for(lengths, extras = ALL_EXTRAS) =
  let(
    base = concat(
      [for (e = selected_extras_in_order(extras)) [e, EXTRA_SPAN]],
      [for (s = selected_lengths_in_order(lengths)) [s, 1]]
    )
  )
  len(base) == 1 && base[0][1] < MIN_COLS ? [[base[0][0], MIN_COLS]] : base;

function pack_rows(items, rows_count, cap) =
  _ffd_pack(items, 0, [for (i = [0 : rows_count - 1]) []], [for (i = [0 : rows_count - 1]) 0], cap);

function _ffd_pack(items, idx, rows, row_weights, cap) =
  idx >= len(items)
    ? rows
    : let(
        item = items[idx],
        target = _first_fitting_row(row_weights, item[1], cap, 0)
      )
      _ffd_pack(
        items, idx + 1,
        [for (ri = [0 : len(rows) - 1]) ri == target ? concat(rows[ri], [item]) : rows[ri]],
        [for (ri = [0 : len(rows) - 1]) ri == target ? row_weights[ri] + item[1] : row_weights[ri]],
        cap
      );

// The assert turns an under-provisioned grid into a named error instead
// of unbounded recursion (which would just hang). Unreachable for this
// project's weights - every selection from 1 to all 11 lengths is covered
// by tests/drawer.test.mjs - but a future change to MAX_COLS or the item
// weights could otherwise break it silently.
function _first_fitting_row(row_weights, item_weight, cap, ri) =
  assert(ri < len(row_weights), str("no row has room for an item of weight ", item_weight, " at cap ", cap, " - grid_rows()/grid_cols() under-provisioned"))
  (row_weights[ri] + item_weight <= cap) ? ri : _first_fitting_row(row_weights, item_weight, cap, ri + 1);

function build_rows(lengths, extras = ALL_EXTRAS) =
  pack_rows(items_for(lengths, extras), grid_rows(lengths, extras), grid_cols(lengths, extras));

function col_width(span) = span * CW + (span - 1) * DIV;

// Sum of every earlier column's width+divider in this row, plus the side
// wall - i.e. the absolute X where column `ci` starts.
function row_x_before(row, ci) =
  ci == 0 ? SIDE : row_x_before(row, ci - 1) + col_width(row[ci - 1][1]) + DIV;

// `inlay`: "yes" cuts a pocket for a separate glue-in letter piece (placed
// by model.scad); "no" fuses the raised label directly into the front
// wall instead, one piece, no pocket.
//
// Structured as TWO separate boolean stages, not one difference() with
// everything lumped into its first union() child: OpenSCAD's difference()
// is a pure set operation (result = child[0] minus the rest) with no
// "this cut happened before that addition" ordering the way CadQuery's
// sequential .cut().fuse() had. The ledge wedge and its row label sit
// in the exact same footprint as that row's own pocket cut (the ledge is
// meant to survive *inside* the hollowed-out compartment) - lumping them
// into the cut's own union() child made the pocket cut remove them too.
// Caught live: a real render showed every compartment with no ledge or
// label at all, just a plain hollow box. Fix: hollow everything out first
// (its own complete difference()), then add the ledges/labels as a
// separate union() on top of that already-hollowed result.
module drawer(name, inlay, lengths = ALL_LENGTHS, extras = ALL_EXTRAS) {
  assert(inlay == "yes" || inlay == "no", str("drawer(): inlay must be \"yes\" or \"no\", got ", inlay));
  // With washers and nuts selectable, "no lengths" is a legitimate choice
  // but "nothing at all" is not: it would give a weight of 0, hence 0
  // columns, and emit a drawer with no compartments in it rather than
  // failing. Caught here so the message names the cause.
  assert(selection_weight(lengths, extras) > 0,
         "drawer(): nothing selected - pick at least one length, or washers/nuts");
  rows = build_rows(lengths, extras);
  dw = drawer_width(grid_cols(lengths, extras));
  dd = drawer_depth(grid_rows(lengths, extras));
  top = H - 0.8;
  union() {
    difference() {
      union() {
        cube([dw, dd, H]);
        gauge(name, dw);
      }
      for (ri = [0 : len(rows) - 1]) {
        row = rows[ri];
        y = FRONT + ri * (CD + DIV);
        for (ci = [0 : len(row) - 1]) {
          x = row_x_before(row, ci);
          w = col_width(row[ci][1]);
          translate([x, y, FLOOR]) cube([w, CD, H + 1 - FLOOR]);
        }
      }
      if (inlay == "yes") size_label_pocket(name);
      // Side notches (interlock with the cabinet's rails - see
      // lib/cabinet.scad): blind, stopping short of the front by
      // NOTCH_STOP_MARGIN. Overshoot past the back (dd+1) and past each
      // outer face (-0.1/+0.1) to avoid a degenerate coincident-face cut
      // right at the drawer's own boundary.
      //
      // The groove's ceiling is deliberately left as a flat 2mm overhang
      // - it's the one face on the drawer a slicer wants to support
      // (~400mm2 across both walls). Chamfering it at 45 deg removes the
      // support, but it also turns the face the drawer's weight hangs on
      // from horizontal into a 45 deg slope, which raises the normal
      // force, and so the sliding friction, by about 40%. Smooth travel
      // won that trade: the support here is a thin strip in an open
      // groove and comes away easily.
      translate([-0.1, NOTCH_STOP_MARGIN, H / 2 - NOTCH_H / 2])
        cube([NOTCH_D + 0.1, dd - NOTCH_STOP_MARGIN + 1, NOTCH_H]);
      translate([dw - NOTCH_D, NOTCH_STOP_MARGIN, H / 2 - NOTCH_H / 2])
        cube([NOTCH_D + 0.1, dd - NOTCH_STOP_MARGIN + 1, NOTCH_H]);
    }
    for (ri = [0 : len(rows) - 1]) {
      row = rows[ri];
      y = FRONT + ri * (CD + DIV);
      for (ci = [0 : len(row) - 1]) {
        x = row_x_before(row, ci);
        w = col_width(row[ci][1]);
        translate([x, 0, 0]) ledge_wedge(w, y, top);
        translate([x + w / 2, y + TAB / 2, top]) sized_text(str(name, row[ci][0]), 0.6);
      }
    }
    if (inlay == "no") size_label_raised(name);
  }
}
