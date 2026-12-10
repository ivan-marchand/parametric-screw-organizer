import { renderScad, bboxOf, test, assert, assertAssertionFailure, assertNoManifoldWarnings, run } from "./harness.mjs";
import { fullModelSource } from "./model_source.mjs";

test("default selection (M2,M3,M4) with inlay=yes renders one clean combined STL", async () => {
  const { stl, warnings } = await renderScad(fullModelSource(), { withFont: true, render: true });
  assertNoManifoldWarnings(warnings);
  // sanity: the combined STL contains at least 3 drawers + 1 cabinet + 3 letters
  // worth of disjoint geometry - check it's non-trivially large rather than
  // trying to count discrete bodies from a flat triangle soup.
  assert(bboxOf(stl).xmax > 0, "expected non-empty combined geometry");
});

test("inlay=no also renders cleanly, with no loose letters placed", async () => {
  const { stl, warnings } = await renderScad(fullModelSource({ inlayNo: true }), { withFont: true, render: true });
  assertNoManifoldWarnings(warnings);
  assert(bboxOf(stl).xmax > 0, "expected non-empty combined geometry");
});

test("deselecting every size fails loudly, not silently", async () => {
  await assertAssertionFailure(renderScad(fullModelSource({ allNo: true }), { withFont: true }));
});

test("washers and nuts can be turned off from the Customizer parameters", async () => {
  const { stl, warnings } = await renderScad(
    fullModelSource({ inlayNo: true, washers: false, nuts: false, lengths: [0, 1, 2] }),
    { withFont: true, render: true }
  );
  assertNoManifoldWarnings(warnings);
  assert(bboxOf(stl).xmax > 0, "expected non-empty combined geometry");
});

test("leaving a drawer with nothing in it at all fails loudly", async () => {
  // Lengths were mandatory while washers and nuts were unconditional. Now
  // that all three are selectable, "no lengths" is a legitimate choice but
  // "nothing whatsoever" has to be caught - otherwise it emits a drawer
  // with zero compartments instead of complaining.
  await assertAssertionFailure(renderScad(
    fullModelSource({ washers: false, nuts: false, lengths: [] }),
    { withFont: true }
  ));
});

run();
