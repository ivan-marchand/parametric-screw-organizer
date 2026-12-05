// CI matrix: a representative sample, not the full 63-subset x 2-inlay
// cartesian product (126 renders) - per docs/design.md's own scoping. Per-
// size x per-inlay coverage lives in tests/drawer.test.mjs (direct, cheaper
// than going through the full model); this file covers what's unique to
// model.scad itself: the selection/layout logic across different
// combinations of sizes, including the two combos the release workflow
// builds as standard assets.
import { renderScad, bboxOf, test, assert, assertNoManifoldWarnings, run } from "./harness.mjs";
import { modelSourceFor, SIZE_NAMES } from "./model_source.mjs";

const COMBOS = [
  { names: SIZE_NAMES, inlay: "yes", label: "all six sizes, inlay yes (standard release combo)" },
  { names: SIZE_NAMES, inlay: "no", label: "all six sizes, inlay no (standard release combo)" },
  { names: ["M2", "M5"], inlay: "yes", label: "two sizes" },
  { names: ["M1.6", "M2.5", "M3", "M4"], inlay: "no", label: "four sizes" },
];

test("representative size/inlay combinations render as one clean, non-overlapping STL", async () => {
  for (const { names, inlay, label } of COMBOS) {
    const { stl, warnings } = await renderScad(modelSourceFor(names, inlay), { withFont: true, render: true });
    assertNoManifoldWarnings(warnings);
    assert(bboxOf(stl).xmax > 0, `${label}: expected non-empty combined geometry`);
  }
});

run();
