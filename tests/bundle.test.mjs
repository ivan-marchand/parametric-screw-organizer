// dist/model-bundled.scad is the single-file build to publish, since a
// Customizer-style tool won't resolve include <lib/...>. It's
// generated from model.scad + lib/, so it can go stale the moment either
// changes - these tests are what stop that happening silently.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { renderScad, test, assert, assertEqual, run } from "./harness.mjs";
import { buildBundle } from "../tools/bundle.mjs";

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUNDLE_PATH = path.join(REPO_ROOT, "dist", "model-bundled.scad");

// Same reduced selection applied to both sources, so the comparison
// renders one small drawer instead of the full six-size model.
function reduce(src) {
  let out = src;
  for (const [v, val] of [
    ["include_M1_6", "no"], ["include_M2", "yes"], ["include_M2_5", "no"],
    ["include_M3", "no"], ["include_M4", "no"], ["include_M5", "no"],
  ]) {
    out = out.replace(new RegExp(`${v}(\\s*)= "[a-z]+"`), `${v}$1= "${val}"`);
  }
  for (const mm of [5, 6, 8, 10, 12, 14, 16, 18, 20, 25]) {
    out = out.replace(new RegExp(`include_${mm}mm(\\s*)= "[a-z]+"`), `include_${mm}mm$1= "no"`);
  }
  return out;
}

test("the committed bundle is up to date with model.scad and lib/", () => {
  assert(fs.existsSync(BUNDLE_PATH), "dist/model-bundled.scad is missing - run: node tools/bundle.mjs");
  const onDisk = fs.readFileSync(BUNDLE_PATH, "utf8");
  assert(
    onDisk === buildBundle(),
    "dist/model-bundled.scad is stale - model.scad or lib/*.scad changed since it was generated. Run: node tools/bundle.mjs"
  );
});

test("the bundle is self-contained - no include <> left to resolve", () => {
  const bundle = fs.readFileSync(BUNDLE_PATH, "utf8");
  const leftover = bundle.match(/^include\s*<[^>]+>/gm) || [];
  assertEqual(leftover.length, 0);
});

test("the bundle keeps its Customizer parameters above /* [Hidden] */", () => {
  const bundle = fs.readFileSync(BUNDLE_PATH, "utf8");
  const hiddenAt = bundle.indexOf("/* [Hidden] */");
  assert(hiddenAt > 0, "bundle has no /* [Hidden] */ marker");
  const params = bundle.slice(0, hiddenAt);
  // Every Customizer-facing parameter has to land above the marker...
  for (const v of ["include_M1_6", "include_M2", "include_M5", "include_4mm", "include_25mm", "inlay"]) {
    assert(params.includes(`${v} `) || params.includes(`${v}=`) || params.includes(`${v}  `),
      `expected ${v} above /* [Hidden] */, where the Customizer looks for parameters`);
  }
  // ...and the inlined dimensional constants have to land below it, or
  // the Customizer would offer every one of them as an editable field.
  for (const v of ["CW =", "SIDE =", "NOTCH_H =", "SIZE_TABLE ="]) {
    assert(!params.includes(v), `expected ${v} below /* [Hidden] */, not offered as a Customizer parameter`);
  }
});

test("the bundle renders the same geometry as the multi-file model", async () => {
  const modelSrc = reduce(fs.readFileSync(path.join(REPO_ROOT, "model.scad"), "utf8"));
  const bundleSrc = reduce(fs.readFileSync(BUNDLE_PATH, "utf8"));

  // model.scad's include <lib/...> paths resolve against the virtual-FS
  // root, which the harness mounts lib/ at; the bundle needs none of that.
  const fromModel = await renderScad(modelSrc.replace(/include <lib\//g, "include </lib/"), { withFont: true });
  const fromBundle = await renderScad(bundleSrc, { withFont: true });

  // Compare the SET of facets, not the raw STL text. The two sources
  // define the same things in a different order - the bundle has to put
  // the parameter block above the inlined lib/ contents - and OpenSCAD
  // emits facets in an order that follows definition order, so the bytes
  // differ while the solid doesn't. Sorting first tests the geometry and
  // ignores emission order. (Verified: same 5936 facets either way.)
  const facetSet = (stl) =>
    stl.split("facet normal").slice(1)
      .map((f) => f.split(/\s+/).filter(Boolean).slice(0, 15).join(" "))
      .sort();
  const a = facetSet(fromModel.stl);
  const b = facetSet(fromBundle.stl);

  assertEqual(b.length, a.length);
  // Hash rather than deep-compare so a failure prints a short digest
  // instead of megabytes of STL.
  const digest = (arr) => createHash("sha256").update(arr.join("\n")).digest("hex");
  assertEqual(digest(b), digest(a));
});

run();
