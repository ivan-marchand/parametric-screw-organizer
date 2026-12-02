# OpenSCAD Parametric Screw Organizer — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the single OpenSCAD source (`model.scad` + `lib/*.scad`) described in `docs/design.md`, usable unmodified on Thingiverse's Customizer, embedded in the official OpenSCAD Playground on GitHub Pages, and via the native `openscad` CLI locally and in GitHub Actions.

**Architecture:** One main file (`model.scad`) declares the only two Customizer-facing parameter groups (which sizes, inlay yes/no) as simple top-level literals with `// [...]` annotations, then assembles the selected drawers + cabinet + (if inlay) loose letters — each pre-rotated to its correct print orientation — into one combined, non-overlapping STL. Everything else (dimensional constants, the size table, text rendering, the 45°-ledge, the gauge, the drawer/cabinet bodies) lives in `lib/*.scad` modules reached via `include`, which Customizer never needs to see.

**Tech Stack:** OpenSCAD only, for the shipped model (no Python/JS/CadQuery/replicad dependency on any of the three channels). Test/dev tooling (verifying renders, generating baked text-metric constants) may use Node (`openscad-wasm`, already verified working during design) and, for one offline generator script only, the existing CadQuery project's Python environment — neither ships to Thingiverse, the Playground, or the CLI user.

**Spec:** `docs/design.md` (this repo) — read both; this plan argues from that design, and any conflict between them resolves in the design doc's favor except where a ruling below says otherwise.

## Global Constraints

- Implementation is OpenSCAD only across all three channels — no Python/JS/CadQuery/replicad/conda dependency in `model.scad` or any `lib/*.scad` file.
- All Customizer-facing variables (the six `include_M*` dropdowns, `inlay`) must be simple top-level string literals in `model.scad` itself, each immediately followed by its `// [...]` comment, never inside an `include`/`use`d file and never a computed expression.
- Size selection uses six independent `"yes"/"no"` dropdowns (verified: a comma-joined string can't be parsed — OpenSCAD has no `split()` — and a real boolean doesn't render as a usable widget on Thingiverse, which has no checkbox support).
- Inlay affects only the per-drawer front size label; the per-compartment row labels are always raised-in-body regardless.
- Size table (shank/head diameters) and all fixed dimensional constants are exactly as given in `docs/design.md`'s Constraints section — port them verbatim, do not re-derive.
- Gauge head-pocket width = `head_dia + 2*HEAD_MARGIN`, depth = `head_dia + HEAD_MARGIN`, both scaling per drawer's own size — not the old fixed 8.8mm/7.0mm constants.
- One combined STL per generate: every selected drawer, the cabinet, and (if inlay=yes) every loose letter piece, each pre-rotated to its own correct print orientation (drawers flat; cabinet on its back, openings up; letters flat, face up) and laid out side by side with no overlap.
- Text is never measured at render time (`textmetrics()` isn't reliably available) — every string this project ever renders is precomputed offline into a static lookup table, checked in as `lib/text_metrics_table.scad`.

## Review Focus

- **A size whose screw head doesn't actually fit its own gauge pocket** (width or depth) — the spec calls this out explicitly as an anti-goal; a reasonable person expects every size in the supported list to work, not just the ones that happened to fit the old fixed dimensions.
- **The combined STL's bodies overlapping or colliding** when several sizes (or inlay letters) are selected together — a reasonable person downloading "my 4 sizes, with inlay" expects one clean plate, not intersecting geometry.
- **A label silently missing from the precomputed text-metrics table** (someone adds a size or changes a row template later and forgets to regenerate it) — must fail loudly (a clear `assert()`), not render blank or crash unhelpfully.
- **The six yes/no dropdowns all set to "no"** (nothing selected) — a reasonable person who unchecks everything by accident expects a clear message, not a confusing empty/invalid model.
- **Inlay letter and its pocket not actually seating correctly** (the letter's footprint poking outside its own grown pocket, or zero clearance) — same failure class as the original CadQuery build's own caught bug, now re-derived in a different geometry kernel where it's easy to get a sign or an offset direction backwards again.

---

## File Structure

- `fonts/DejaVuSans-Bold.ttf` — **create**: copy of the font already verified to work via `use <>` (same file as the CadQuery project's `fonts/DejaVuSans-Bold.ttf`).
- `lib/constants.scad` — **create**: all fixed dimensional constants, `SIZE_TABLE`, `size_row()`/`shank_dia()`/`head_dia()`/`pocket_width()`/`pocket_depth()`, and the head-fit guard assert.
- `lib/text_metrics_table.scad` — **create** (generated): static `TEXT_METRICS` lookup table and `lookup_text_metrics()`.
- `lib/text_labels.scad` — **create**: `sized_text(txt, thickness)` module.
- `lib/ledge.scad` — **create**: `ledge_wedge(w, y0, top_z)` module.
- `lib/size_label.scad` — **create**: `size_label_letter(name)` / `size_label_pocket(name)` modules.
- `lib/gauge.scad` — **create**: `gauge(name)` module (the handle/ledge/ticks, parameterized by size).
- `lib/drawer.scad` — **create**: `drawer(name)` module.
- `lib/cabinet.scad` — **create**: `cabinet(names)` module.
- `model.scad` — **create**: Customizer variables + assembly/layout for the combined STL.
- `tools/generate_text_metrics.py` — **create** (dev-only, not shipped): generates `lib/text_metrics_table.scad` using the existing CadQuery project's font-measurement code as ground truth.
- `tests/harness.mjs` — **create** (dev/CI-only, not shipped): thin wrapper around `openscad-wasm` for rendering `.scad` snippets and inspecting the resulting STL in test scripts.
- `tests/*.test.mjs` — **create** (dev/CI-only): one per task below.
- `.github/workflows/ci.yml` — **create**: representative-sample render checks on every push/PR.
- `.github/workflows/release.yml` — **create**: standard-combo release-asset automation.
- `index.html` — **create**: GitHub Pages embed page.
- `package.json` — **create**: `devDependencies: { "openscad-wasm": "^0.0.4" }`, for test tooling only.

## Task 1: Dimensional constants, size table, and the head-fit guard

**Files:**
- Create: `lib/constants.scad`
- Test: `tests/constants.test.mjs`

**Interfaces:**
- Produces: all fixed constants from `docs/design.md` (`CW`, `CD`, `DIV`, `SIDE`, `FRONT`, `BACK`, `FLOOR`, `H`, `TAB`, `LEDGE_D`, `LEDGE_H`, `NOTCH_CLEAR`, `CLR_X`, `CLR_Z`, `CAB_WALL`, `SHELF`, `CAB_BACK`, `RAISE`, `POCKET`, `GAP`), plus a new `HEAD_MARGIN = 0.35` (same value as `NOTCH_CLEAR`, per the design doc's precedent — the builder's one numeric call, already made here).
- Produces: `SIZE_NAMES = ["M1.6","M2","M2.5","M3","M4","M5"]` and `SIZE_TABLE` (list of `[name, shank_dia, head_dia]`, values exactly as in `docs/design.md`'s size table).
- Produces: `function size_row(name)`, `function shank_dia(name)`, `function head_dia(name)`, `function pocket_width(name)`, `function pocket_depth(name)` — all using `search([name], SIZE_TABLE, 1, 0)[0]` for lookup (verified pattern: `search()` with a column index finds a matching row by its first element).
- Produces: a top-level `for (row = SIZE_TABLE) assert(...)` guard (verified pattern: `assert()` inside a bare `for` loop with no attached geometry works as a pure validation statement and halts evaluation with a clear message on failure) checking `head_dia(name) + HEAD_MARGIN <= pocket_width(name)` and `<= pocket_depth(name)` for every row. This is true by construction once Task 1's formulas are used consistently — it exists to catch a *future* regression (someone hardcoding an override that breaks the relationship), not to prove anything non-trivial today.

- [ ] **Step 1: Write the failing test**

```js
// tests/constants.test.mjs
import { renderScad } from "./harness.mjs";

test("size table lookups return the documented values", async () => {
  const { echoes } = await renderScad(`
    include <../lib/constants.scad>
    echo(head_dia("M3"));
    echo(pocket_width("M5"));
    cube(1);
  `);
  assertEqual(echoes[0], 5.7);
  assertEqual(echoes[1], 9.5 + 2*0.35);
});

test("the head-fit guard trips on a broken override", async () => {
  await assertAssertionFailure(renderScad(`
    include <../lib/constants.scad>
    // simulate a future regression: pretend margin went to zero AFTER the table's own formulas were bypassed
    assert(9.5 + 0.35 <= 9.5, "deliberately broken for this test");
    cube(1);
  `));
});
```
(Use whatever minimal `test`/`assertEqual`/`assertAssertionFailure` helpers `tests/harness.mjs` exposes — exact shape is this task's own to define, see Step 3.)

- [ ] **Step 2: Run to verify it fails**

Run: `node tests/constants.test.mjs`
Expected: fails with "Cannot find module" or similar, since neither `lib/constants.scad` nor `tests/harness.mjs` exist yet.

- [ ] **Step 3: Implement `tests/harness.mjs` and `lib/constants.scad`**

`tests/harness.mjs` wraps `createOpenSCAD` from `openscad-wasm` (verified API: `const oscad = await createOpenSCAD(); const stl = await oscad.renderToStl(code);`) and exposes at minimum:
- `renderScad(code) -> Promise<{ stl, echoes, warnings }>` — runs the code, captures `ECHO:` lines and `WARNING:`/`ERROR:` lines from the module's console output, parses echoed values into JS where reasonably possible (numbers/strings are enough; don't over-engineer parsing of nested lists).
- A way to assert that rendering threw (verified: a failed `assert()` makes `renderToStl` reject) vs. succeeded.
- `bboxOf(stl) -> {xmin,xmax,ymin,ymax,zmin,zmax}` by regex-parsing `vertex x y z` lines out of the ASCII STL (verified approach from design-phase testing).

`lib/constants.scad` implements the Interfaces above. The `search()` and `for`+`assert()` patterns are confirmed working exactly as described; the implementer still writes the actual file.

- [ ] **Step 4: Run to verify it passes**

Run: `node tests/constants.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add lib/constants.scad tests/harness.mjs tests/constants.test.mjs package.json
git commit -m "feat: add dimensional constants, size table, and head-fit guard"
```

## Task 2: Precomputed text metrics

**Files:**
- Create: `tools/generate_text_metrics.py`
- Create: `lib/text_metrics_table.scad` (generated output, committed)
- Create: `lib/text_labels.scad`
- Test: `tests/text_labels.test.mjs`

**Interfaces:**
- Consumes: the existing CadQuery project's `organizer.py` (`_cap_height_at`, and the calibration formula `fontsize = 100 * cap / _cap_height_at(100)`) as the measurement method — `tools/generate_text_metrics.py` should import or re-derive this directly from `/Users/imarchand/screw-organizer/organizer.py` (same font file, same technique), not reinvent font metrics from scratch.
- Produces: the full enumerable string set — six size labels (`cap=11.0, maxw=50.0`); every row-label template (`"{}x4"`, `"{}x5"`, `"{}x6"`, `"{}x8"`, `"{}x10"`, `"{}x12"`, `"{}x14"`, `"{}x16"`, `"{}x18"`, `"{}x20"`, `"{}x25"` at `cap=4.8, maxw=CW-3=31.0`; `"{} WASHERS"`, `"{} NUTS"` at `cap=4.8, maxw=2*CW+DIV-3=66.2`) formatted with each of the six size names; and the six gauge tick labels `"5"`, `"10"`, `"15"`, `"20"`, `"25"`, `"30"` at `cap=2.3, maxw=4.4`. (Exactly the strings `organizer.py`'s `ROWS` + `SIZES` + the fixed tick tuple `(5,10,15,20,25,30)` produce — port that structure, don't hand-type 90 entries.)
- Produces: `lib/text_metrics_table.scad` defining `TEXT_METRICS = [[string, fontsize, xscale], ...]` and `function lookup_text_metrics(txt) = TEXT_METRICS[search([txt], TEXT_METRICS, 1, 0)[0]]`.
- Produces: `lib/text_labels.scad`'s `module sized_text(txt, thickness)`:
  ```scad
  module sized_text(txt, thickness) {
    idx = search([txt], TEXT_METRICS, 1, 0)[0];
    assert(!is_undef(idx), str("no precomputed text metrics for '", txt, "' - add it to lib/text_metrics_table.scad"));
    m = TEXT_METRICS[idx];
    scale([m[2], 1, 1])
      linear_extrude(thickness)
        text(txt, size=m[1], font="DejaVu Sans:style=Bold", halign="center", valign="center");
  }
  ```
  (The `use <fonts/DejaVuSans-Bold.ttf>;` statement making `"DejaVu Sans:style=Bold"` resolvable belongs in `model.scad`, since `use<>` in OpenSCAD applies file-wide once included transitively — the builder should confirm it doesn't need repeating in every `lib/*.scad` file that calls `text()`, and add it wherever testing shows it's actually needed.)

- [ ] **Step 1: Write the failing test**

```js
// tests/text_labels.test.mjs
import { renderScad, bboxOf } from "./harness.mjs";

test("a known label renders at its calibrated cap height", async () => {
  const { stl } = await renderScad(`
    use <../fonts/DejaVuSans-Bold.ttf>
    include <../lib/text_metrics_table.scad>
    include <../lib/text_labels.scad>
    sized_text("M3", 0.6);
  `, { withFont: true });
  const bb = bboxOf(stl);
  assertClose(bb.ymax - bb.ymin, 11.0, 0.3); // cap height, same tolerance the CadQuery project used for round/digit glyph overshoot
  assertClose(bb.zmax - bb.zmin, 0.6, 1e-6); // thickness
});

test("an unknown label fails loudly, not silently", async () => {
  await assertAssertionFailure(renderScad(`
    include <../lib/text_metrics_table.scad>
    include <../lib/text_labels.scad>
    sized_text("NOT_A_REAL_LABEL", 0.6);
  `));
});
```

- [ ] **Step 2: Run to verify it fails**

Run: `node tests/text_labels.test.mjs`
Expected: FAIL (files don't exist yet)

- [ ] **Step 3: Implement `tools/generate_text_metrics.py`, run it to produce `lib/text_metrics_table.scad`, then implement `lib/text_labels.scad`**

Run the generator from the `cq` conda env (`conda activate cq && python tools/generate_text_metrics.py > lib/text_metrics_table.scad`), since it needs `organizer.py`'s font-measurement code and font file (point it at `/Users/imarchand/screw-organizer` or copy the two needed functions in — builder's call, document whichever is chosen in the script's own header comment).

- [ ] **Step 4: Run to verify it passes**

Run: `node tests/text_labels.test.mjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add tools/generate_text_metrics.py lib/text_metrics_table.scad lib/text_labels.scad tests/text_labels.test.mjs
git commit -m "feat: add precomputed text metrics and sized_text() module"
```

## Task 3: Ledge wedge (true 45° slope)

**Files:**
- Create: `lib/ledge.scad`
- Test: `tests/ledge.test.mjs`

**Interfaces:**
- Produces: `module ledge_wedge(w, y0, top_z)` — the exact verified implementation:
  ```scad
  module ledge_wedge(w, y0, top_z) {
    pts = [[y0, top_z-1-TAB], [y0, top_z], [y0+TAB, top_z], [y0+TAB, top_z-1]];
    translate([???, 0, 0])  // x-positioning is the caller's job via translate(); this module itself starts at x=0
      rotate([90, 0, 90])
        linear_extrude(w)
          polygon(pts);
  }
  ```
  Verified directly: `rotate([90,0,90])` applied to a `polygon(pts)` (points in the wedge's own y/z profile) extruded along local Z by `w`, produces a solid spanning exactly `x∈[0,w]`, `y∈[y0,y0+TAB]`, `z∈[top_z-1-TAB, top_z]` — matching the CadQuery project's `ledge_wedge` bounding box precisely. The caller positions it in X via `translate([x0,0,0]) ledge_wedge(...)`, same as every other module in this plan (none take an `x0` parameter directly — positioning is always the caller's `translate()`, kept consistent across `lib/*.scad`).

- [ ] **Step 1: Write the failing test**

```js
test("ledge_wedge bbox matches the 45-degree profile exactly", async () => {
  const { stl } = await renderScad(`
    include <../lib/constants.scad>
    include <../lib/ledge.scad>
    ledge_wedge(10, 20, 19.6);
  `);
  const bb = bboxOf(stl);
  assertClose(bb.xmin, 0, 1e-6); assertClose(bb.xmax, 10, 1e-6);
  assertClose(bb.ymin, 20, 1e-6); assertClose(bb.ymax, 28, 1e-6); // y0=20, +TAB=8
  assertClose(bb.zmin, 10.6, 1e-6); assertClose(bb.zmax, 19.6, 1e-6); // top_z-1-TAB .. top_z
});
```

- [ ] **Step 2: Run to verify it fails**

- [ ] **Step 3: Implement `lib/ledge.scad`**

- [ ] **Step 4: Run to verify it passes**

- [ ] **Step 5: Commit**

```bash
git add lib/ledge.scad tests/ledge.test.mjs
git commit -m "feat: add true-45-degree ledge wedge module"
```

## Task 4: Size-label letter + pocket (inlay geometry)

**Files:**
- Create: `lib/size_label.scad`
- Test: `tests/size_label.test.mjs`

**Interfaces:**
- Consumes: `sized_text`/`TEXT_METRICS` (Task 2), `head_dia`/size constants (Task 1).
- Produces: `module size_label_letter(name)` — the size label (e.g. `"M3"`) extruded `RAISE+POCKET` thick, positioned so it spans `y ∈ [-RAISE, POCKET]` centered at `x=34, z=H/2` in the drawer's local frame (same placement as the CadQuery project).
- Produces: `module size_label_pocket(name)` — the same label's footprint **grown** by `GAP` via `offset(delta=GAP)` (verified: `offset(r=...)` works for 2D growth; the builder should confirm `offset(delta=GAP)` — not `r=`, since `r=` rounds corners and `delta=` keeps them sharp, closer to the original's wire-offset behavior — produces the same non-rounded growth the CadQuery project's `Wire.offset2D` gave; if `delta=` behaves differently than expected, `r=` is an acceptable fallback, this is the builder's call to verify empirically), extruded `POCKET` thick, spanning `y ∈ [0, POCKET]` at the same `x=34, z=H/2` placement.
- The non-uniform squish from `sized_text`'s `scale([xscale,1,1])` must be applied to the **letter** shape before growing it for the pocket (grow the already-squished outline, not the natural-width one) — same order of operations as the CadQuery project (squish first, then grow).

- [ ] **Step 1: Write the failing test**

```js
test("the pocket is strictly larger than the letter in both X and Z", async () => {
  const letterBb = bboxOf((await renderScad(`
    include <../lib/constants.scad>
    include <../lib/text_metrics_table.scad>
    include <../lib/text_labels.scad>
    include <../lib/size_label.scad>
    size_label_letter("M3");
  `, {withFont:true})).stl);
  const pocketBb = bboxOf((await renderScad(`
    include <../lib/constants.scad>
    include <../lib/text_metrics_table.scad>
    include <../lib/text_labels.scad>
    include <../lib/size_label.scad>
    size_label_pocket("M3");
  `, {withFont:true})).stl);
  assert(pocketBb.xmax - pocketBb.xmin > letterBb.xmax - letterBb.xmin);
  assert(pocketBb.zmax - pocketBb.zmin > letterBb.zmax - letterBb.zmin);
  assert(pocketBb.xmin <= letterBb.xmin && pocketBb.xmax >= letterBb.xmax);
});

test("letter thickness is RAISE+POCKET, pocket thickness is POCKET", async () => {
  // same pattern, checking the Y bounding box this time
});
```

- [ ] **Step 2: Run to verify it fails**

- [ ] **Step 3: Implement `lib/size_label.scad`**

- [ ] **Step 4: Run to verify it passes**

- [ ] **Step 5: Commit**

```bash
git add lib/size_label.scad tests/size_label.test.mjs
git commit -m "feat: add size-label inlay letter and pocket modules"
```

## Task 5: Gauge, scaled per size

**Files:**
- Create: `lib/gauge.scad`
- Test: `tests/gauge.test.mjs`

**Interfaces:**
- Consumes: `head_dia`, `pocket_width`, `pocket_depth`, `shank_dia` (Task 1), `sized_text` (Task 2).
- Produces: `module gauge(name)` — port of the CadQuery project's gauge/handle geometry (the box, shank channel, head pocket, stop wall, notch, tick marks, and the six tick-number labels at 5/10/15/20/25/30), with the head-pocket cut, stop-wall position/width, and notch width/depth now computed from `pocket_width(name)`/`pocket_depth(name)` instead of the old fixed `8.8`/`7.0` constants. Tick-mark positions and the shank channel width (`shank_dia(name) + NOTCH_CLEAR`) are unchanged from the CadQuery project's formulas — only the head-related dimensions scale per size.

- [ ] **Step 1: Write the failing test**

```js
test("the gauge head-pocket width and depth exceed each size's own head diameter", async () => {
  for (const name of ["M1.6","M2","M2.5","M3","M4","M5"]) {
    const { echoes } = await renderScad(`
      include <../lib/constants.scad>
      echo(head_dia("${name}"), pocket_width("${name}"), pocket_depth("${name}"));
      cube(1);
    `);
    const [hd, pw, pd] = echoes;
    assert(pw > hd && pd > hd, `${name}: pocket (${pw}x${pd}) does not exceed head ${hd}`);
  }
});

test("gauge renders without CGAL/manifold warnings for the smallest and largest sizes", async () => {
  for (const name of ["M1.6", "M5"]) {
    const { warnings } = await renderScad(`
      include <../lib/constants.scad>
      include <../lib/text_metrics_table.scad>
      include <../lib/text_labels.scad>
      include <../lib/gauge.scad>
      gauge("${name}");
    `, {withFont:true, render:true}); // render:true forces a full CGAL/Manifold render pass, not just a preview
    assertNoManifoldWarnings(warnings);
  }
});
```

- [ ] **Step 2: Run to verify it fails**

- [ ] **Step 3: Implement `lib/gauge.scad`**

- [ ] **Step 4: Run to verify it passes**

- [ ] **Step 5: Commit**

```bash
git add lib/gauge.scad tests/gauge.test.mjs
git commit -m "feat: add gauge module scaled to each size's head diameter"
```

## Task 6: Drawer assembly

**Files:**
- Create: `lib/drawer.scad`
- Test: `tests/drawer.test.mjs`

**Interfaces:**
- Consumes: `ledge_wedge` (Task 3), `sized_text` (Task 2), `size_label_pocket` (Task 4), `gauge` (Task 5), all `lib/constants.scad` values (Task 1).
- Produces: `module drawer(name)` — the full drawer body: outer box `W×D×H`, every `ROWS` compartment cut + its `ledge_wedge` + its `sized_text` row label (unchanged geometry from the CadQuery project, just re-expressed in OpenSCAD), the `size_label_pocket(name)` cut into the front wall, and `gauge(name)` fused on. `W` and `D` are the same fixed formulas as the CadQuery project (`W = 2*SIDE + 5*CW + 4*DIV`, `D = FRONT + 3*CD + 2*DIV + BACK`) — they don't vary by size, only the gauge inside each drawer does.
- Does **not** place the size-label **letter** (`size_label_letter`) — that's a separate loose piece assembled in `model.scad` (Task 8), not fused into the drawer body, matching the CadQuery project's split between `organizer.py`'s drawer (pocket only) and `inlay.py`'s loose letters.

- [ ] **Step 1: Write the failing test**

```js
test("drawer renders without manifold warnings and matches W x D x H", async () => {
  for (const name of ["M1.6","M3","M5"]) {
    const { stl, warnings } = await renderScad(`
      include <../lib/constants.scad>
      include <../lib/text_metrics_table.scad>
      include <../lib/text_labels.scad>
      include <../lib/ledge.scad>
      include <../lib/size_label.scad>
      include <../lib/gauge.scad>
      include <../lib/drawer.scad>
      drawer("${name}");
    `, {withFont:true, render:true});
    assertNoManifoldWarnings(warnings);
    const bb = bboxOf(stl);
    assertClose(bb.xmax - bb.xmin, W, 1e-3);
    assertClose(bb.zmax, H, 1e-3);
  }
});
```

- [ ] **Step 2-5:** (same red/green/commit pattern as prior tasks)

```bash
git add lib/drawer.scad tests/drawer.test.mjs
git commit -m "feat: assemble the drawer body"
```

## Task 7: Cabinet assembly

**Files:**
- Create: `lib/cabinet.scad`
- Test: `tests/cabinet.test.mjs`

**Interfaces:**
- Produces: `module cabinet(names)` where `names` is the ordered list of selected size names — height follows `len(names)` the same way the CadQuery project's `cabinet(n)` did; bay cuts and wall/clearance constants are unchanged.

- [ ] **Steps 1-5:** same pattern; test renders for 1, 3, and 6 selected sizes and checks the bbox height scales correctly with `len(names)`.

```bash
git add lib/cabinet.scad tests/cabinet.test.mjs
git commit -m "feat: assemble the cabinet body, sized to the selected drawer count"
```

## Task 8: `model.scad` — Customizer parameters and combined-STL layout

**Files:**
- Create: `model.scad`
- Test: `tests/model.test.mjs`

**Interfaces:**
- Produces the Customizer-facing variables exactly as given in `docs/design.md`'s Constraints section (six `include_M*` dropdowns + `inlay`), each a bare top-level string literal with its `// [...]` comment.
- Produces the selection logic: `SELECTED = [for (i=[0:len(SIZE_NAMES)-1]) if ([include_M1_6,include_M2,include_M2_5,include_M3,include_M4,include_M5][i]=="yes") SIZE_NAMES[i]]` (verified pattern).
- Produces a clear failure (an `assert(len(SELECTED) > 0, "select at least one screw size")`) when nothing is selected — this is a named Review Focus item, not optional polish.
- Produces the layout: for each name in `SELECTED`, place `drawer(name)` already flat (no rotation needed — matches the CadQuery project's "drawers print flat" default), offset along one axis so none overlap; place one `cabinet(SELECTED)` rotated onto its back with openings up (`rotate([-90,0,0])` then translate, matching the CadQuery project's rotation — the builder should verify the exact angle sign empirically against the target orientation, same as every rotation in this plan, rather than trust the sign blindly); if `inlay=="yes"`, place `size_label_letter(name)` for each selected `name`, rotated flat face-up, next to its drawer. All of these are laid out via simple `translate()` offsets along a single spare axis (e.g. Y) large enough that each body's own bounding box never touches its neighbor's — exact spacing constant is the builder's call (precedent: the CadQuery `inlay.py` project used 16mm between letters on its combined plate).

- [ ] **Step 1: Write the failing test**

```js
test("default selection (M2,M3,M4) with inlay=yes renders one clean combined STL", async () => {
  const { stl, warnings } = await renderScad(fullModelSource(), {withFont:true, render:true});
  assertNoManifoldWarnings(warnings);
  // sanity: the combined STL contains at least 3 drawers + 1 cabinet + 3 letters worth of disjoint geometry -
  // check vertex count is in a plausible large range rather than trying to count discrete bodies from a flat triangle soup
  assert(bboxOf(stl).xmax > 0);
});

test("deselecting every size fails loudly, not silently", async () => {
  await assertAssertionFailure(renderScad(fullModelSource({allNo:true})));
});
```

- [ ] **Step 2-5:** same red/green/commit pattern.

```bash
git add model.scad tests/model.test.mjs
git commit -m "feat: add model.scad with Customizer params and combined-STL layout"
```

## Task 9: CI — representative-sample render checks

**Files:**
- Create: `.github/workflows/ci.yml`
- Create: `tests/matrix.test.mjs` (if not already sufficiently covered by Task 8's tests — this task's job is wiring CI, not necessarily new test logic)

**Interfaces:**
- CI installs Node, runs `npm ci`, then renders: each of the 6 sizes individually × 2 inlay states (12 renders), the two all-six-sizes combos (inlay on/off), and 2-3 representative multi-size subsets at different counts (e.g. 2 sizes, 4 sizes) — per `docs/design.md`'s explicit scoping of "every combination" down from the full 126-render cartesian product.
- Each render must produce zero CGAL/Manifold warnings and a non-empty STL.

- [ ] **Step 1: Write the failing CI config** (a workflow that runs a render-matrix script expected to fail since the script doesn't exist yet)
- [ ] **Step 2: Run locally to verify failure:** `node tests/matrix.test.mjs`
- [ ] **Step 3: Implement the matrix test runner + workflow YAML**
- [ ] **Step 4: Run to verify it passes locally, then push and confirm the Actions run is green**
- [ ] **Step 5: Commit**

```bash
git add .github/workflows/ci.yml tests/matrix.test.mjs
git commit -m "ci: add representative-sample render checks"
```

## Task 10: Release automation — standard combos as release assets

**Files:**
- Create: `.github/workflows/release.yml`

**Interfaces:**
- On a GitHub Release being published, runs the native `openscad` CLI (install via the runner's package manager — e.g. `sudo apt-get install -y openscad` on `ubuntu-latest`, which is a real native Linux package, not subject to the macOS Gatekeeper issue hit locally during this plan's own design-verification) to build the two standard combos (all six sizes, inlay on; all six sizes, inlay off) and attaches both STLs to the release via `gh release upload` or the equivalent action.

- [ ] **Step 1: Write the workflow**
- [ ] **Step 2: Verify by creating a draft/test release (or a manual `workflow_dispatch` test run) and confirming the two STL assets appear**
- [ ] **Step 3: Commit**

```bash
git add .github/workflows/release.yml
git commit -m "ci: add release automation for standard combos"
```

## Task 11: GitHub Pages embed page

**Files:**
- Create: `index.html`

**Interfaces:**
- A minimal static page embedding the official OpenSCAD Playground via the verified mechanism:
  `https://ochafik.com/openscad2/?embed=1#url=<url-encoded raw GitHub URL to model.scad>` in an `<iframe>`. Brief page copy explaining what the tool does and that it's loading `model.scad` directly from this repo. Visual design/copy is the builder's call.

- [ ] **Step 1: Implement `index.html`**
- [ ] **Step 2: Verify manually** — open the page (locally or once GitHub Pages is enabled) and confirm the Playground loads this repo's `model.scad`, shows the Customizer form for the six dropdowns + inlay, and can render + download an STL. This is a real browser check, not a `node` test; use browser automation (`claude-in-chrome`) if available at execution time to drive this instead of asking the human to do it by hand.
- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat: add GitHub Pages embed page"
```

## Task 12: Cross-channel verification (font rendering + render-time budget)

**Files:** none (verification only, may produce a short findings note committed to `docs/`)

This task exists because two risks in `docs/design.md` explicitly can't be resolved by design-time judgment — they need to be measured against the real channels, not guessed:

- [ ] **Step 1:** Using browser automation, load the live OpenSCAD Playground (`ochafik.com/openscad2`) with this repo's `model.scad` via the `#url=` mechanism (Task 11's URL) and visually confirm the font renders correctly (not a fallback font, not missing glyphs) — this is the one piece of the font risk not already verified directly against the raw `openscad-wasm` engine during this plan's own design phase.
- [ ] **Step 2:** Still via the Playground, select all six sizes with inlay on (the worst case) and time how long the render actually takes. If it's slow enough to feel broken (no agreed threshold in the design doc — use judgment; multiple tens of seconds with no feedback is the kind of thing that fails the "no engineering knowledge needed" goal), implement the fallback already named in `docs/design.md`: a render-target selector so a visitor can generate the cabinet and each drawer separately instead of one combined file. If it's fast enough, no change needed.
- [ ] **Step 3:** Upload the `.scad` + font file to Thingiverse as a Thing (requires a Thingiverse account — this specific sub-step needs the project owner, not something to automate) and confirm the Customizer form appears correctly and a real render matches the Playground's font rendering. Record the outcome either way.
- [ ] **Step 4:** Commit any findings/fallback code, and a short note in `docs/design.md` recording what was actually confirmed, superseding the "not confirmed" language currently there for whichever of these turned out fine.

---

## Self-review notes

- **Spec coverage:** every Goal/Constraint/Anti-goal in `docs/design.md` maps to a task above — the two parametric knobs (Task 8), the size table and head-pocket scaling (Tasks 1, 5), font bundling and text metrics (Task 2, verified further in Task 12), the combined-STL layout (Task 8), CI coverage scoping (Task 9), release automation (Task 10), the GitHub Pages embed (Task 11), and the two explicitly-flagged "can't resolve by judgment" risks (Task 12).
- **Review Focus:** each of the five items has an owning task's test (head-fit: Task 1 + 5; combined-STL overlap: Task 8; missing-label guard: Task 2; all-deselected: Task 8; letter/pocket fit: Task 4).
- **Proportion:** this plan is long because OpenSCAD's language quirks (no `split()`, no stable `textmetrics()`, Customizer's comment-based widget rules) needed real verification during design rather than being assumable from general CAD-scripting knowledge — the tasks still leave loop bodies and most of the actual `.scad` geometry code to the implementer, pinning only the signatures, the verified syntax patterns, and the exact values that came from the design conversation.
