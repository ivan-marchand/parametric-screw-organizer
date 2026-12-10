import { renderScad, bboxOf, test, assertClose, assertAssertionFailure, run } from "./harness.mjs";

test("a known label renders at its calibrated cap height", async () => {
  const { stl } = await renderScad(`
    include </lib/text_metrics_table.scad>
    include </lib/text_labels.scad>
    sized_text("M3", 0.6);
  `, { withFont: true });
  const bb = bboxOf(stl);
  // Allow a little slack for digit/round-glyph optical overshoot - the
  // CadQuery project hit a similar ~4% overshoot on DejaVu; kept a loose
  // tolerance here too rather than assume Liberation Sans has none.
  assertClose(bb.ymax - bb.ymin, 11.0, 0.5);
  assertClose(bb.zmax - bb.zmin, 0.6, 1e-6); // thickness
});

test("an unknown label fails loudly, not silently", async () => {
  await assertAssertionFailure(renderScad(`
    include </lib/text_metrics_table.scad>
    include </lib/text_labels.scad>
    sized_text("NOT_A_REAL_LABEL", 0.6);
  `));
});

run();
