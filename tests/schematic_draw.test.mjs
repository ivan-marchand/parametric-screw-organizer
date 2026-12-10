// schematic.js's drawing, exercised against a recording stand-in for the
// canvas 2D context. The arithmetic is covered by tests/schematic.test.mjs
// (and compared against the real SCAD functions there); what this file
// checks is the part that arithmetic can't: that the compartments land
// inside the canvas, don't overlap each other, and all carry a readable
// label - the ways a correct layout still draws wrong.
import { test, assert, assertEqual, run } from "./harness.mjs";
import { renderSchematic, drawerLayout, ALL_LENGTHS, ALL_EXTRAS } from "../schematic.js";

const CANVAS_W = 640, CANVAS_H = 340;

// Records what was drawn rather than drawing it. measureText approximates
// a proportional face at ~0.55em average advance - deliberately a little
// WIDER than a real system font, so a label this stand-in says fits is
// very unlikely to overflow in a real browser.
function recordingContext() {
  const calls = { rects: [], texts: [] };
  const ctx = {
    fillStyle: "", strokeStyle: "", lineWidth: 1,
    font: "12px sans-serif", textAlign: "left", textBaseline: "alphabetic",
    clearRect() {},
    fillRect(x, y, w, h) { calls.rects.push({ x, y, w, h, fill: this.fillStyle }); },
    strokeRect(x, y, w, h) { calls.rects.push({ x, y, w, h, stroke: this.strokeStyle }); },
    fillText(text, x, y) { calls.texts.push({ text, x, y, size: fontSize(this.font) }); },
    measureText(text) { return { width: text.length * fontSize(this.font) * 0.55 }; },
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
  };
  return { ctx, calls };
}
function fontSize(font) {
  const m = /(\d+(?:\.\d+)?)px/.exec(font);
  return m ? Number(m[1]) : 12;
}

function draw(names, lengths, extras) {
  const { ctx, calls } = recordingContext();
  const caption = { textContent: "" };
  renderSchematic({ getContext: () => ctx, width: CANVAS_W, height: CANVAS_H }, caption, names, lengths, extras);
  return { calls, caption };
}

const overlaps = (a, b) =>
  a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 &&
  a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;

test("every compartment is labelled, in bounds, and clear of its neighbours - at every selection size", () => {
  const selections = [
    [["M3"], ["x4"], []],
    [["M3"], [], [" WASHERS"]],
    [["M2", "M3"], ["x4", "x5", "x6"], [" WASHERS", " NUTS"]],
    [["M1.6", "M2", "M2.5", "M3", "M4", "M5"], ALL_LENGTHS, ALL_EXTRAS], // the busiest case
  ];
  for (const [names, lengths, extras] of selections) {
    const label = `${names.length} sizes / ${lengths.length} lengths / ${extras.length} extras`;
    const { calls } = draw(names, lengths, extras);
    const layout = drawerLayout(lengths, extras);
    const expected = layout.rows.flat().map(([l]) => l.trim());

    for (const want of expected) {
      assert(calls.texts.some((t) => t.text === want), `${label}: compartment "${want}" was never labelled`);
    }
    for (const t of calls.texts) {
      assert(t.size >= 7, `${label}: "${t.text}" drawn at ${t.size}px - too small to read`);
      assert(t.x >= 0 && t.x <= CANVAS_W && t.y >= 0 && t.y <= CANVAS_H, `${label}: "${t.text}" drawn outside the canvas`);
    }
    for (const r of calls.rects) {
      assert(
        r.x >= -0.01 && r.y >= -0.01 && r.x + r.w <= CANVAS_W + 0.01 && r.y + r.h <= CANVAS_H + 0.01,
        `${label}: a rect spills outside the canvas: ${JSON.stringify(r)}`
      );
    }
  }
});

test("compartment cells tile their row without overlapping each other", () => {
  const { calls } = draw(["M3"], ALL_LENGTHS, ALL_EXTRAS);
  // Compartment cells are the hairline-stroked rects; the drawer body,
  // front marker and stack boxes use the other colours.
  const cells = calls.rects.filter((r) => r.stroke === "#d8a876");
  const layout = drawerLayout(ALL_LENGTHS, ALL_EXTRAS);
  assertEqual(cells.length, layout.rows.flat().length);
  for (let i = 0; i < cells.length; i++) {
    for (let j = i + 1; j < cells.length; j++) {
      assert(!overlaps(cells[i], cells[j]),
        `cells ${i} and ${j} overlap: ${JSON.stringify(cells[i])} vs ${JSON.stringify(cells[j])}`);
    }
  }
});

test("the front edge is marked on the big grid and on every drawer in the stack", () => {
  // "Which end is the handle" is not recoverable from a top-down
  // rectangle, so it is drawn explicitly - and must stay drawn.
  const names = ["M2", "M3", "M4"];
  const { calls } = draw(names, ["x4", "x5"], [" NUTS"]);
  assert(calls.texts.some((t) => /^FRONT/.test(t.text)), "expected a FRONT label on the big grid");

  // One solid front bar per stack box, plus one on the big grid.
  const bars = calls.rects.filter((r) => r.fill === "#b5651d" && r.h <= 3.01);
  assertEqual(bars.length, names.length + 1);

  // Each bar sits at the BOTTOM of the box it belongs to - see the
  // orientation test below for why that end is the front.
  const bodies = calls.rects.filter((r) => r.stroke === "#b5651d");
  for (const bar of bars) {
    assert(
      bodies.some((b) => Math.abs(bar.y + bar.h - (b.y + b.h)) < 3.5 && Math.abs(bar.x - b.x) < 0.01),
      `a front bar at y=${bar.y} is not at the bottom edge of any drawer box`
    );
  }
});

test("the drawer is drawn from above, not mirrored: the front row is nearest the FRONT marker", () => {
  // Caught live, by the question "is the preview from above or from
  // below?" - it was from below. The model is right-handed (+x right, +y
  // toward the back, +z up) but a canvas's y axis points DOWN, so mapping
  // model y straight onto it mirrors the drawer. The result still looks
  // like a perfectly ordinary plan view; it just has left and right
  // swapped against the real part, which is exactly the kind of error
  // nobody catches by glancing at it.
  //
  // Two independent facts pin the view, and both must hold:
  //   1. row 0 (the front row) is drawn BELOW the later rows, and
  //   2. within a row, the first compartment is drawn to the LEFT.
  // Together those make model +y run up the canvas and model +x run
  // right, which is the view looking down into the open drawer.
  const { calls } = draw(["M2"], ALL_LENGTHS, ALL_EXTRAS);
  const layout = drawerLayout(ALL_LENGTHS, ALL_EXTRAS);
  assertEqual(layout.rows[0][0][0].trim(), "WASHERS"); // guards the fixture itself

  const at = (label) => {
    const t = calls.texts.find((x) => x.text === label);
    assert(t, `no compartment labelled "${label}" was drawn`);
    return t;
  };
  // Front row (WASHERS/NUTS/x4) below the middle row (x5...), which is
  // below the back row (x14...). Canvas y grows downward, so "below"
  // means a LARGER y.
  assert(at("WASHERS").y > at("x5").y, "the front row must be drawn below the middle row");
  assert(at("x5").y > at("x14").y, "the middle row must be drawn below the back row");

  // ...and the front marker is below the front row, not above it.
  const frontLabel = calls.texts.find((t) => /^FRONT/.test(t.text));
  assert(frontLabel.y > at("WASHERS").y, "the FRONT marker must sit past the front row, not behind the back row");

  // Left-to-right within the front row, matching the printed drawer:
  // washers on the left, then nuts, then x4.
  assert(at("WASHERS").x < at("NUTS").x, "washers must be drawn left of nuts");
  assert(at("NUTS").x < at("x4").x, "nuts must be drawn left of x4");
});

test("the caption names the drawers and their compartment count", () => {
  const { caption } = draw(["M2", "M4"], ["x4", "x5", "x6"], [" WASHERS"]);
  assert(/2 drawers \(M2, M4\)/.test(caption.textContent), `got: ${caption.textContent}`);
  assert(/4 compartments each/.test(caption.textContent), `got: ${caption.textContent}`);
});

test("an empty selection explains itself instead of drawing an empty box", () => {
  const noSizes = draw([], ALL_LENGTHS, ALL_EXTRAS);
  assertEqual(noSizes.calls.rects.length, 0);
  assert(/at least one screw size/.test(noSizes.caption.textContent), `got: ${noSizes.caption.textContent}`);

  const noContents = draw(["M3"], [], []);
  assertEqual(noContents.calls.rects.length, 0);
  assert(/at least one length, or washers\/nuts/.test(noContents.caption.textContent), `got: ${noContents.caption.textContent}`);
});

run();
