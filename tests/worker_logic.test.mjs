// Verifies worker.js's per-part source generators (drawerSource,
// cabinetSource, letterSource) actually render cleanly on their own - the
// real behavior behind the "separate STL per part, zipped" feature. Uses
// tests/harness.mjs's direct-filesystem mounting (fast, no local server
// needed) since these are pure .scad-source-string builders, not the
// fetch-based flow (already covered by tests/browser_fetch_flow.test.mjs).
import { renderScad, bboxOf, test, assert, assertNoManifoldWarnings, run } from "./harness.mjs";
import { drawerSource, cabinetSource, letterSource } from "../worker.js";

test("drawerSource renders a single drawer cleanly", async () => {
  const { stl, warnings } = await renderScad(drawerSource("M3", "yes"), { withFont: true, render: true });
  assertNoManifoldWarnings(warnings);
  assert(bboxOf(stl).xmax > 0, "expected non-empty drawer geometry");
});

test("drawerSource threads a custom length selection through to drawer()", async () => {
  const source = drawerSource("M3", "yes", ["x4", "x6"]);
  assert(source.includes('drawer("M3", "yes", ["x4","x6"])'), `expected the lengths list in the generated source, got:\n${source}`);
  const { warnings } = await renderScad(source, { withFont: true, render: true });
  assertNoManifoldWarnings(warnings);
});

test("cabinetSource renders the cabinet, pre-rotated for printing (z=cabinet depth, not height)", async () => {
  const { stl, warnings } = await renderScad(cabinetSource(["M2", "M3", "M4"]), { withFont: true, render: true });
  assertNoManifoldWarnings(warnings);
  const bb = bboxOf(stl);
  assert(bb.zmin >= -1e-6, "expected the print-oriented cabinet to sit at z>=0");
  assert(bb.zmax > 50, "expected z to span the cabinet's depth (not just its original, shorter opening height)");
});

test("letterSource renders a single flat letter, 1.4mm thick", async () => {
  const { stl, warnings } = await renderScad(letterSource("M3"), { withFont: true, render: true });
  assertNoManifoldWarnings(warnings);
  const bb = bboxOf(stl);
  assert(Math.abs(bb.zmax - bb.zmin - 1.4) < 1e-3, `expected 1.4mm thickness, got ${bb.zmax - bb.zmin}`);
});

run();
