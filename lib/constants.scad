// Dimensional constants ported from the CadQuery project's organizer.py,
// plus the size table and the gauge head-pocket clearance margin.

CW = 34.0;
CD = 32.0;
DIV = 1.2;
SIDE = 4.0; // drawer side wall thickness - thick enough for NOTCH_D to leave solid material behind it
FRONT = 2.0;
BACK = 1.6;
FLOOR = 1.2;
H = 31.2; // drawer outer height - FLOOR of that is the floor, leaving 30mm of usable compartment depth
TAB = 8.0;
LEDGE_D = 17.0;
LEDGE_H = 6.0;
NOTCH_CLEAR = 0.35;
CLR_X = 0.4;
CLR_Z = 0.6;
CAB_WALL = 3.0;

// Shallow recesses in the cabinet's underside that locate self-adhesive
// silicone bumper feet (the common 1/2" / 12.7mm round cabinet-door
// bumpers). Deliberately shallower than the bumper is tall, so it still
// stands proud and does its job - the recess only stops it wandering.
BUMPER_DIA = 13.2; // 12.7mm bumper + clearance
BUMPER_RECESS_H = 1.0;
BUMPER_INSET = 10.0; // centre inset from each edge of the cabinet footprint

// Side notch (drawer) / rail (cabinet) interlock - carries the drawer's
// weight (so the cabinet needs no shelf under it) and keeps stacked
// drawers aligned without a visible gap.
//
// The notch is blind at the drawer's front: pushing the drawer in brings
// that solid block up against the rail's front tip, which is what seats
// the drawer and stops it going further. Since the rail starts at
// NOTCH_STOP_MARGIN and the notch opens at the same value, the drawer
// comes to rest with its front face flush with the cabinet's - shifting
// one relative to the other is how you'd make it sit proud or recessed.
// The notch stays open at the drawer's back, so the drawer can still be
// pulled all the way out and removed.
NOTCH_H = 5.0; // the drawer-side groove's height (Z), centered on the drawer's own mid-height
NOTCH_D = 2.0; // how deep the notch cuts into the drawer's side wall
// The rail is deliberately SHORTER than the groove it rides in. Sizing both
// from NOTCH_H (which is what this did at first) gives the joint exactly
// 0.00mm of vertical clearance - fine in CAD, an interference fit on an FDM
// printer, where a rail that comes out 0.05mm proud will not enter a groove
// that came out 0.05mm shy. The drawer then simply refuses to go in.
NOTCH_CLR_Z = 0.4;
RAIL_H = NOTCH_H - NOTCH_CLR_Z;
// Where a drawer comes to rest inside its bay, measured from the bay's own
// floor. The drawer hangs: it drops until its groove ceilings land on the
// rail tops, so this is set by RAIL_Z below, not by anything under it. Half
// of CLR_Z puts that resting height mid-bay, leaving the same small gap
// above the drawer as below it - at CLR_Z = 0 the bottom drawer would sit
// flat on the cabinet floor and drag on it.
DRAWER_HANG_Z = CLR_Z / 2;
RAIL_Z = H / 2 + NOTCH_H / 2 + DRAWER_HANG_Z - RAIL_H; // bay-local z of the rail's underside
// Length of the solid (un-notched) block at the drawer's front. Only has
// to be thick enough to take the rail tip butting against it, so it's
// kept short: a longer notch means the rail stays engaged further as the
// drawer is pulled out, which supports it better when it's most of the
// way open.
NOTCH_STOP_MARGIN = 2.0;
RAIL_PROTRUSION = CLR_X + NOTCH_D - 0.2; // crosses the CLR_X gap, enters the notch, 0.2mm clearance at the back
RAISE = 0.8;
POCKET = 0.6;
GAP = 0.2;
HEAD_MARGIN = 0.35; // clearance margin added to head diameter for the gauge pocket

// Drawer outer width/depth now depend on the selected-lengths grid (see
// lib/drawer.scad's grid_cols()/grid_rows()) rather than being fixed - a
// drawer with fewer selected lengths packs into fewer columns and/or rows,
// so its own footprint shrinks instead of leaving unused material.
function drawer_width(cols) = 2 * SIDE + cols * CW + (cols - 1) * DIV;
function drawer_depth(rows) = FRONT + rows * CD + (rows - 1) * DIV + BACK;

// Front size-label cap height/max width - must match
// tools/generate_text_metrics.mjs's SIZE_CAP/SIZE_MAXW exactly, since every
// size name's precomputed entry in lib/text_metrics_table.scad was
// calibrated against these same two numbers.
SIZE_CAP = 11.0;
SIZE_MAXW = 50.0;

SIZE_NAMES = ["M1.6", "M2", "M2.5", "M3", "M4", "M5"];

// [name, shank_dia, head_dia]
SIZE_TABLE = [
  ["M1.6", 1.6, 3.0],
  ["M2",   2.0, 3.8],
  ["M2.5", 2.5, 4.6],
  ["M3",   3.0, 5.7],
  ["M4",   4.0, 7.6],
  ["M5",   5.0, 9.5],
];

// search(..., 1, 0)[0] returns a bare number (the index) when found, but an
// empty LIST `[]` (not undef) when nothing matches - is_num() is the real
// found/not-found check, not is_undef() or len().
function size_row(name) =
  assert(is_num(search([name], SIZE_TABLE, 1, 0)[0]), str("unknown size '", name, "'"))
  SIZE_TABLE[search([name], SIZE_TABLE, 1, 0)[0]];
function shank_dia(name) = size_row(name)[1];
function head_dia(name) = size_row(name)[2];
function pocket_width(name) = head_dia(name) + 2 * HEAD_MARGIN;
function pocket_depth(name) = head_dia(name) + HEAD_MARGIN;

// The gauge's stop wall (lib/gauge.scad) is the little wall the underside of
// a screw head butts against while you read its length off the ruler. The
// shank notch runs straight through it, so what's actually left standing is
// a pair of pegs, one either side.
//
// Sizing that wall to the head pocket alone - which is what it used to do -
// makes each peg exactly as wide as the gap between head and shank: 1.07mm
// for M2, 0.88mm for M1.6, barely two extrusions at a 0.4mm nozzle. Printed,
// they came out visibly fragile. So the wall is widened past the pocket
// whenever the pocket alone wouldn't leave GAUGE_PEG_W on each side; the
// bigger sizes already clear it and are untouched. A wider wall costs
// nothing - it sits on solid ledge, and the head still stops against it.
GAUGE_PEG_W = 1.6;
function gauge_channel_width(name) = shank_dia(name) + NOTCH_CLEAR;
function stop_wall_width(name) =
  max(pocket_width(name), gauge_channel_width(name) + 2 * GAUGE_PEG_W);
function gauge_peg_width(name) = (stop_wall_width(name) - gauge_channel_width(name)) / 2;

// Regression guard: every size's head must fit the pocket formula above.
// True by construction today - this exists to catch a future change that
// breaks the relationship (e.g. a hardcoded override), not to prove
// anything non-trivial right now.
for (row = SIZE_TABLE)
  assert(
    row[2] + HEAD_MARGIN <= pocket_width(row[0]) && row[2] + HEAD_MARGIN <= pocket_depth(row[0]),
    str("head does not fit pocket for size ", row[0])
  );
