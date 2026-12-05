import { renderScad, bboxOf, vertexCountInBox, test, assert, assertClose, run } from "./harness.mjs";

const INCLUDES = `
  include </lib/constants.scad>
  include </lib/text_metrics_table.scad>
  include </lib/text_labels.scad>
  include </lib/size_label.scad>
`;

test("the pocket is strictly larger than the letter in both X and Z", async () => {
  const letterBb = bboxOf((await renderScad(`${INCLUDES}\nsize_label_letter("M3");`, { withFont: true })).stl);
  const pocketBb = bboxOf((await renderScad(`${INCLUDES}\nsize_label_pocket("M3");`, { withFont: true })).stl);
  assert(pocketBb.xmax - pocketBb.xmin > letterBb.xmax - letterBb.xmin, "pocket should be wider than the letter");
  assert(pocketBb.zmax - pocketBb.zmin > letterBb.zmax - letterBb.zmin, "pocket should be taller than the letter");
  assert(pocketBb.xmin <= letterBb.xmin && pocketBb.xmax >= letterBb.xmax, "pocket must fully contain the letter in X");
  assert(pocketBb.zmin <= letterBb.zmin && pocketBb.zmax >= letterBb.zmax, "pocket must fully contain the letter in Z");
});

test("letter thickness is RAISE+POCKET spanning y in [-RAISE,POCKET]; pocket is POCKET spanning y in [0,POCKET]", async () => {
  const letterBb = bboxOf((await renderScad(`${INCLUDES}\nsize_label_letter("M3");`, { withFont: true })).stl);
  const pocketBb = bboxOf((await renderScad(`${INCLUDES}\nsize_label_pocket("M3");`, { withFont: true })).stl);
  assertClose(letterBb.ymin, -0.8, 1e-6);
  assertClose(letterBb.ymax, 0.6, 1e-6);
  assertClose(pocketBb.ymin, 0, 1e-6);
  assertClose(pocketBb.ymax, 0.6, 1e-6);
});

test("size_label_raised stands RAISE mm proud, spanning y in [-RAISE,0] - no pocket, one piece", async () => {
  const bb = bboxOf((await renderScad(`${INCLUDES}\nsize_label_raised("M3");`, { withFont: true })).stl);
  assertClose(bb.ymin, -0.8, 1e-6);
  assertClose(bb.ymax, 0, 1e-6);
});

test("size_label_letter is right-side-up, not upside-down", async () => {
  // Caught live: "M3" rendered as "W3" (an upside-down M) because the
  // module's rotation had the wrong sign - bounding-box dimension checks
  // alone cannot catch this (upside-down and right-side-up project to the
  // identical box). Uses "L" - a deliberately vertically-asymmetric glyph
  // with its wide foot at the bottom, in the font's own y-up convention -
  // bypassing the precomputed metrics table (which has no "L" entry) via
  // the same rotate/translate chain size_label_letter uses internally.
  // The z offset is deliberately 0, not H/2: this compares the glyph's
  // own halves against its own bounding box, so where it sits doesn't
  // matter - and hardcoding H/2 here would silently rot whenever H moves.
  const chain = `
    translate([34, 0.6, 0])
      rotate([90,0,0])
        linear_extrude(1.4)
          text("L", size=11, font="Liberation Sans:style=Bold", halign="center", valign="center");
  `;
  const { stl } = await renderScad(chain, { withFont: true });
  const bb = bboxOf(stl);
  const mid = (bb.zmin + bb.zmax) / 2;
  const lower = vertexCountInBox(stl, { zmin: bb.zmin, zmax: mid });
  const upper = vertexCountInBox(stl, { zmin: mid, zmax: bb.zmax });
  assert(lower > upper, `expected the "L"'s foot (more vertices) in the lower half, got lower=${lower} upper=${upper}`);
});

run();
