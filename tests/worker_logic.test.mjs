// Verifies worker.js's per-part source generators (drawerSource,
// cabinetSource, letterSource) actually render cleanly on their own - the
// real behavior behind the "separate STL per part, zipped" feature. Uses
// tests/harness.mjs's direct-filesystem mounting (fast, no local server
// needed) since these are pure .scad-source-string builders, not the
// fetch-based flow (already covered by tests/browser_fetch_flow.test.mjs).
import { renderScad, bboxOf, test, assert, assertEqual, assertNoManifoldWarnings, run } from "./harness.mjs";
import { drawerSource, cabinetSource, letterSource, requestFromMessage, fetchBytes } from "../worker.js";

test("model sources are fetched with revalidation, never straight from the browser cache", async () => {
  // These .scad files ARE the model. A stale one does not fail, it
  // silently builds something else: an older lib/drawer.scad takes three
  // parameters, so the extras argument is dropped and washers/nuts come
  // back whether or not they were asked for. That shipped - drawers kept
  // appearing with washers and nuts in them while both boxes were
  // unchecked, and cache-busting the worker script alone did not fix it,
  // because the worker was never the stale part.
  //
  // "no-cache" revalidates rather than refetching blindly, so an
  // unchanged file still costs only a 304.
  const seen = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (path, init) => {
    seen.push({ path, cache: init && init.cache });
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(4) };
  };
  try {
    await fetchBytes("lib/drawer.scad");
  } finally {
    globalThis.fetch = realFetch;
  }
  assertEqual(seen.length, 1);
  assertEqual(seen[0].cache, "no-cache");
});

test("a message missing a selection is rejected, not quietly filled in with everything", () => {
  // Found live: a browser serving a fresh index.html alongside a cached
  // worker.js produced drawers with washers and nuts in them even though
  // both boxes were unchecked. index.html is the navigated document and is
  // always refetched; app.js and worker.js are subresources the browser
  // caches heuristically, so the page and the worker can sit at different
  // versions. The old worker ignored the extras argument and let SCAD's
  // own `extras = ALL_EXTRAS` default stand in - a wrong model, silently.
  // A version skew has to announce itself rather than guess.
  const good = { selectedNames: ["M3"], selectedLengths: ["x5"], selectedExtras: [], inlay: "yes" };
  const got = requestFromMessage(good);
  assert(got.selectedExtras.length === 0, "an explicitly empty extras list must survive as empty");

  for (const missing of ["selectedNames", "selectedLengths", "selectedExtras"]) {
    const broken = { ...good };
    delete broken[missing];
    let threw = null;
    try { requestFromMessage(broken); } catch (e) { threw = e; }
    assert(threw !== null, `expected a message with no ${missing} to be rejected`);
    assert(/different versions|reload/i.test(threw.message), `the error should point at the version skew, got: ${threw.message}`);
  }

  let threw = null;
  try { requestFromMessage({ ...good, inlay: "maybe" }); } catch (e) { threw = e; }
  assert(threw !== null, "expected an unknown inlay value to be rejected");
});

test("drawerSource renders a single drawer cleanly", async () => {
  const { stl, warnings } = await renderScad(drawerSource("M3", "yes"), { withFont: true, render: true });
  assertNoManifoldWarnings(warnings);
  assert(bboxOf(stl).xmax > 0, "expected non-empty drawer geometry");
});

test("drawerSource threads a custom length selection through to drawer()", async () => {
  const source = drawerSource("M3", "yes", ["x4", "x6"]);
  assert(source.includes('drawer("M3", "yes", ["x4","x6"],'), `expected the lengths list in the generated source, got:\n${source}`);
  const { warnings } = await renderScad(source, { withFont: true, render: true });
  assertNoManifoldWarnings(warnings);
});

test("drawerSource and cabinetSource both thread the washers/nuts selection through", async () => {
  // The cabinet's bay is sized from the same grid the drawer is, so if
  // only one of the two learned about the extras selection the drawer
  // would no longer fit its own bay - the class of bug
  // tests/fit.test.mjs guards, reachable here through the page's path.
  const lengths = ["x4", "x6"];
  const extras = [" NUTS"];
  const drawerSrc = drawerSource("M3", "no", lengths, extras);
  assert(drawerSrc.includes('drawer("M3", "no", ["x4","x6"], [" NUTS"])'), `expected lengths and extras in the drawer source, got:\n${drawerSrc}`);
  const cabinetSrc = cabinetSource(["M3"], lengths, extras);
  assert(cabinetSrc.includes('[" NUTS"]'), `expected the extras list in the cabinet source, got:\n${cabinetSrc}`);

  const { stl: drawerStl, warnings } = await renderScad(drawerSrc, { withFont: true, render: true });
  assertNoManifoldWarnings(warnings);
  const { echoes } = await renderScad(`
    include </lib/constants.scad>
    include </lib/drawer.scad>
    echo(drawer_width(grid_cols(${JSON.stringify(lengths)}, ${JSON.stringify(extras)})));
    cube(1);
  `);
  const bb = bboxOf(drawerStl);
  assert(Math.abs(bb.xmax - bb.xmin - echoes[0]) < 1e-3, `drawer width ${bb.xmax - bb.xmin} does not match the grid's ${echoes[0]}`);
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
