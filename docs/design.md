# Parametric OpenSCAD Screw Organizer Generator — Design

## Intent and why

The current project (`organizer.py`/`inlay.py`, CadQuery) produces a fixed-parameter
screw organizer: four drawers (M2/M2.5/M3/M4) and a cabinet, with glue-in front
size letters. The next step is to publish this as its own public GitHub repository
where **anyone, with no software engineering knowledge, can generate their own
customized version and download print-ready files** — not just read the source.

The concrete bar is a web page like the author's own ATtiny84 firmware simulator
(https://ivan-marchand.github.io/openflaps/firmware/attiny84/sim/web/): a real,
live computation running entirely in the visitor's browser, served as a static
site with no backend and no install. The same generator must also be runnable
locally from a terminal, and the author explicitly does not want two separate
implementations to keep in sync — there must be exactly one source of truth for
the geometry logic. The author also wants the model usable on **Thingiverse**,
not just GitHub.

**This supersedes an earlier version of this design** that chose a JS/replicad
(OpenCascade.js/WASM) port, which would have kept STEP export but required
building a bespoke web page and a second-language reimplementation. Mid-design,
the author asked about Thingiverse's built-in "Customizer" feature, which
requires an OpenSCAD (`.scad`) source specifically. Once it was confirmed that
(a) OpenSCAD itself has a real, maintained WASM build with an official hosted,
embeddable live-customizer page, and (b) the author was willing to give up STEP
export (STL-only) to get there, OpenSCAD became strictly simpler across the
board — one file, no bespoke web page to build at all — so the approach changed.
See Approaches Considered for the full comparison and why STL-only is accepted.

## Goals

1. **One implementation** — a single OpenSCAD (`.scad`) file (plus its bundled
   font file, see Constraints) — used three ways, with **no custom web page or
   second language required**:
   - **Local/CLI**: the native `openscad` binary, run headlessly
     (`openscad -o out.stl -D 'sizes=["M2","M3"]' -D 'inlay=true' model.scad`
     or equivalent), replacing today's `python organizer.py` / `python inlay.py`
     workflow.
   - **Thingiverse**: upload the `.scad` (+ font file) as a Thing. Thingiverse's
     own Customizer reads the file's top-level variables and their `// [...]`
     comment annotations and generates the parameter form automatically — no
     work beyond writing those comments correctly (see Constraints).
   - **GitHub Pages**: no bespoke UI to build — embed the official, hosted
     **OpenSCAD Playground** (`ochafik.com/openscad2`, built on `openscad-wasm`)
     in an iframe pointed at this repo's `.scad` file, via its documented
     `?embed=1#url=<encoded raw GitHub URL>` deep-link (confirmed: the
     Playground's own README documents `#url=` for "fetch source from this
     URL" specifically to avoid the length limits of inlining source in the
     fragment, iframing is explicitly supported when `embed=1` is set, and
     `raw.githubusercontent.com` was confirmed directly — via its actual
     response header — to serve `Access-Control-Allow-Origin: *`, so the
     cross-origin fetch isn't blocked). The Playground already parses the same
     `// [...]` Customizer comment syntax into live form controls, with a 3D
     preview and STL download, running entirely client-side.
   - **GitHub Actions release automation**: a workflow runs the native `openscad`
     CLI (same binary as local use, trivial to install in CI, no Python/conda/
     OpenCascade install needed) to build a small set of standard combinations
     on each GitHub Release and attaches them as release assets.
2. **Two real parametric knobs** (down from the three originally floated —
   "available diameters" and "screw sizes available" turned out to be the same
   knob):
   - **Which screw sizes to include**, as a subset of a fixed six-size list:
     M1.6, M2, M2.5, M3, M4, M5 (table below). Each selected size contributes
     one drawer, always ordered **M1.6→M5 (the table's fixed order), not
     whatever order someone selected them in** — settled here so the combined
     STL's layout is deterministic regardless of selection order. The
     cabinet's height must follow the number of sizes selected (today's
     `cabinet(n)` already generalizes this to any `n`).
     On Thingiverse/the Playground, this is exposed as a dropdown/vector
     widget (OpenSCAD Customizer has no native "multi-select checkbox list";
     see Constraints for the concrete encoding).
   - **Inlay yes/no** — whether each drawer's big front size label (e.g. "M3")
     is built as today: a separate 1.4mm glue-in letter piece, 0.8mm proud,
     seated 0.2mm-clearance into a 0.6mm pocket — or, when "no," as raised text
     extruded directly into the front wall in one piece, no pocket, no gluing.
     Exposed as a 2-value dropdown (`// [yes, no]`), since OpenSCAD Customizer
     has no real checkbox widget on Thingiverse. Affects **only** the big front
     size label — the per-compartment row labels (`M3x4`, `WASHERS`, `NUTS`,
     etc.) are **always** raised text directly on their ledge regardless, since
     they sit on a flat top layer where even a basic single-extruder printer
     can filament-swap for color, which doesn't work for text in a vertical
     wall.
3. **One combined STL per generate**, not one file per part: all selected
   drawers, the cabinet, and (if inlay=yes) the loose letter pieces are each
   pre-rotated into their own correct print orientation (drawers flat, cabinet
   on its back with openings up, letters flat face-up — same rules as today)
   and laid out side-by-side as disjoint, non-overlapping bodies in one file.
   This is a deliberate call, not left open: Thingiverse's Customizer produces
   exactly one file per click, so "everything you selected, ready to slice" has
   to come out of a single render rather than requiring several separate
   Customizer interactions.
4. Preserve all existing dimensions, clearances, and geometric behavior from
   the current CadQuery build as the baseline (compartment grid, 45°-underside
   ledges, smooth font-outline text, depth gauge with engraved ticks, cabinet
   clearances) — this is a reimplementation in a new language/kernel, not a
   redesign.
5. Generalize the gauge's head-pocket/stop-wall/notch geometry (see
   Constraints) so every selected size's screw head actually fits its own
   drawer's gauge — a real defect found during design, fixed here, not left as
   a follow-up.

## Non-goals (explicitly out of scope)

- **STEP export.** Accepted trade-off for this whole approach: OpenSCAD's
  internal representation is mesh/CSG, not B-rep, so STEP export isn't a
  missing feature to add later, it's structurally unavailable. **STL only.**
  Decided explicitly by the author after this trade-off was raised plainly.
- **Screw head type/shape** (button head vs. socket head vs. pan head, etc.)
  is not modeled. Exactly one head-diameter number per size is used, regardless
  of real-world head profile differences — deliberate, to keep the parameter
  space small.
- **Auto-scaling compartment/drawer/gauge dimensions** for sizes outside
  M1.6–M5 (e.g. M6, M8, M10...). The fixed physical proportions (34×32mm
  compartments, 20.4mm drawer height, a gauge ruled to 30mm) were sized for
  M2–M4 and are being stretched, not redesigned, to cover M1.6–M5. Bigger
  sizes are a different project.
- **A maintained parallel Python/CadQuery (or JS/replicad) implementation.**
  Both are retired in favor of the single OpenSCAD source. (Keeping either in
  git history, or tagged, for reference is fine and left to the builder — not
  a live deliverable.)
- **Arbitrary/freeform diameters.** The six sizes and their diameters are a
  fixed, curated table (below), not a text field a visitor can type a number
  into.
- **A backend server.** No on-demand server-side generation anywhere —
  Thingiverse's own render pipeline, the embedded Playground, and local/CI use
  are all either the visitor's/CI's own compute or a third party's existing
  infrastructure, not something this project hosts.
- **M1**, and any other sub-M1.6 size. Investigated and explicitly excluded —
  no verified source for an M1 screw in this head style, and M1.6 is itself the
  smallest size in ISO 261's "preferred" metric series (M1.2/M1.4/M1.7/M1.8 are
  all "second choice," rarer sizes).

## Anti-goals

(Things that would make this a failure even if it technically runs.)

- A web page, or a Thingiverse Thing, that requires installing anything,
  creating an account, or reading/writing code to use.
- Any supported size/inlay combination producing a geometrically invalid or
  non-watertight STL — letters that don't overlap their pockets beyond the
  designed clearance, no self-intersecting or non-manifold bodies.
- Any selected size's screw head not actually fitting inside its own drawer's
  gauge head-pocket (in both width and depth).
- Ending up maintaining two independent geometry implementations after all.
- A font dependency that silently renders differently (or fails) between a
  desktop OpenSCAD install, the CI/CLI run, Thingiverse's render servers, and
  the embedded Playground (see Constraints — this is a real risk particular to
  OpenSCAD's per-environment font handling and must be deliberately managed,
  not assumed away).

## Constraints

- **Size table** (shank diameter = nominal M size; head diameter used for the
  gauge's head-pocket sizing):

  | Size | Shank dia (mm) | Head dia (mm) | Source |
  |---|---|---|---|
  | M1.6 | 1.6 | 3.0 | verified product spec (M1.6×4, hex socket head) |
  | M2 | 2.0 | 3.8 | ISO 7380-1 table, `dk` max |
  | M2.5 | 2.5 | 4.6 | ISO 7380-1 table, `dk` max |
  | M3 | 3.0 | 5.7 | ISO 7380-1 table, `dk` max (matches today's script) |
  | M4 | 4.0 | 7.6 | ISO 7380-1 table, `dk` max (matches today's script) |
  | M5 | 5.0 | 9.5 | ISO 7380-1 table, `dk` max |

  Note: M1.6's source is a hex-socket-head product listing, not the same
  button-head ISO 7380-1 table as the other five sizes — accepted deliberately,
  consistent with "head type isn't modeled, it's just one number."

- **The gauge's head-pocket, stop wall, and notch are currently hardcoded to a
  fixed width** (±4.4mm / 8.8mm total, inherited from the old M2–M4-only
  design) **and must become a function of each drawer's own head diameter plus
  a clearance margin**, not a constant — M1.6's 3.0mm head would be loose in a
  fixed 8.8mm-wide pocket, and M5's 9.5mm head would not fit at all. The exact
  clearance margin is the builder's call, informed by the existing
  `NOTCH_CLEAR = 0.35mm` precedent used for a similar shank-clearance purpose.
  This scaling applies to the pocket's **depth** too (the current
  `pocket = 7.0` constant, how far the head slides in before hitting the stop
  wall, was sized for M4's 7.6mm head) — otherwise a bigger head could pass a
  width check while still not physically fitting, violating the Anti-goals.
  Settled here rather than left as an open formula: scale **both** dimensions
  the same way — pocket width = `head_dia + 2*margin` (as today, ±half that
  around the screw axis) and pocket depth = `head_dia + margin` — i.e. treat
  the head-pocket as a square-ish clearance zone sized directly off each
  drawer's own head diameter in both directions, not just the one dimension
  the old fixed-width design happened to need scaled before. Because a clean,
  non-manifold-free render doesn't actually prove a head physically fits its
  pocket (it only proves the mesh is valid), add a cheap **parameter-level**
  check alongside the geometry — before or instead of rendering anything,
  assert `head_dia + margin <= pocket_width` and `<= pocket_depth` for every
  size in the table — so a future change to the size table or the margin that
  breaks this is caught immediately rather than only by someone noticing a
  part doesn't fit.
- **Customizer-compatible structure**: all variables that need to appear as
  form fields (on both Thingiverse and the embedded Playground) must be simple
  top-level literals in the **main** `.scad` file — not inside a file reached
  via `use`/`include`, and not computed expressions. Helper modules/functions
  (the drawer, cabinet, ledge, gauge, text/offset helpers) can live in
  included files as today's `organizer.py`/`inlay.py` are already split, but
  the two user-facing parameters themselves (size selection, inlay yes/no)
  must be declared directly in the main file, with their Customizer comment
  annotations immediately after:
  ```
  /* [Sizes] */
  include_M1_6 = "no";  // [yes, no]
  include_M2   = "yes"; // [yes, no]
  include_M2_5 = "no";  // [yes, no]
  include_M3   = "yes"; // [yes, no]
  include_M4   = "yes"; // [yes, no]
  include_M5   = "no";  // [yes, no]
  /* [Options] */
  inlay = "yes"; // [yes, no]
  ```
  **Verified directly (not guessed):** a single comma-joined string (the
  option originally floated here) does not actually work — OpenSCAD has no
  `split()` or other string-tokenizing builtin (confirmed: calling `split()`
  produces a "WARNING: Ignoring unknown function" and evaluates to `undef`,
  not a real result). The six-dropdown encoding above was tested end to end
  (six `"yes"/"no"` variables → `[for (i=...) if (flags[i]=="yes")
  SIZE_TABLE[i][0]]` → the correct subset) and is also the only encoding that
  works on **both** platforms: Thingiverse's Customizer has no checkbox
  widget (confirmed earlier), so a real boolean (`true`/`false`, which *would*
  render as a checkbox in the Playground's own UI) would silently fail to
  produce a usable widget on Thingiverse specifically — a 2-value dropdown
  works on both.
- **Font bundling.** `text()`'s `font=` parameter resolves a *name* via
  fontconfig, not a path — but a `.ttf`/`.otf` can be shipped alongside the
  `.scad` and registered without a system install via
  `use <fonts/DejaVuSans-Bold.ttf>;` inside the script. Confirmed to work for
  desktop OpenSCAD and the native CLI (fontconfig mechanism), **and verified
  directly against the WASM engine itself** (via the `openscad-wasm` npm
  package, writing the font into its virtual filesystem and referencing it
  with the exact same `use <path>;` statement): without the font loaded, a
  named `text()` render fails outright (no silent fallback font); with it
  loaded via `use<>`, it renders the real glyph outlines correctly. So the
  earlier worry that WASM needs a separate `addFonts()` call instead of
  `use<>` turned out to be wrong for the underlying engine — the same
  `use<>` statement works everywhere tested so far.
  **Still not independently verified**: the *official* hosted OpenSCAD
  Playground specifically (its own wrapper around `openscad-wasm` may bundle
  fonts differently than the raw engine does) and a real Thingiverse
  Customizer render (multi-file Things with a `use`-d font as an attached
  file is a known/common pattern there, but not confirmed for this project
  specifically). The builder should spot-check both directly before
  shipping — this is no longer the single biggest unverified risk in this
  design (that's now render-time/performance, below), but it's still worth
  confirming on the two channels that weren't directly testable here.
- **No runtime text-metrics dependency.** The Python version's `text_faces()`
  measures a rendered "M" glyph's real bounding box at run time to calibrate
  an exact cap height, then squishes in X only if a label is too wide. The
  direct OpenSCAD equivalent, `textmetrics()`, requires a development
  snapshot build, not a stable release — not something to depend on being
  present identically across desktop OpenSCAD, Thingiverse's server renderer,
  and `openscad-wasm`. Settled here rather than left as a cross-channel risk:
  **don't measure text at render time at all.** Every string this project ever
  renders is drawn from a small, fully-enumerable, fixed set decided at
  authoring time (six size labels, the fixed row-label templates × six sizes,
  and the gauge's digit ticks) — so the equivalent of "measure once, calibrate,
  squish if needed" can be done once by the builder while writing the script
  (checked against desktop OpenSCAD, which does support `textmetrics()` in a
  snapshot build, or simply by rendering and eyeballing/measuring the result),
  with the resulting per-label `fontsize`/X-scale baked in as constants. This
  removes the cross-channel risk entirely, at the cost of needing to re-check
  those constants by hand if the label set, cap heights, or font ever change.
  The squish mechanism itself (`scale([k,1,1])` applied to an extruded
  `text()`, squishing X only, leaving the cap height in Y untouched) is
  verified directly — same technique as the CadQuery project's non-uniform
  `Matrix` scale, confirmed to behave identically in OpenSCAD.
  The actual per-label numbers should be generated with a small one-off dev
  script (not part of the shipped implementation on any of the three
  channels) reusing the existing CadQuery project's own font-measurement code
  (`organizer.py`'s `text_faces`/`_cap_height_at`, already built and tested
  against this exact font file) as the source of ground truth, emitting a
  static `.scad` lookup table checked into this repo.
- **No Python, CadQuery, matplotlib, scipy, JS, replicad, or conda dependency
  anywhere in the new repo.** The implementation is OpenSCAD only, across all
  three channels.
- Must keep the existing project's validity bar (no non-manifold/self-
  intersecting geometry) — OpenSCAD's own render step (`F6`/`--render`) is the
  practical equivalent of today's `check_solid`/`tessellate_check`, since a
  non-manifold CSG result typically fails or warns at render time; the
  builder should treat a clean render (no CGAL/Manifold warnings), plus the
  parameter-level head-fit check above, as the bar. **"Every combination" does
  not mean all 63 non-empty size subsets × 2 inlay states (126 renders) in
  CI** — settled here as unnecessary cost, not a real coverage gap: render
  each of the 6 sizes individually × 2 inlay states (12), the two all-six
  combos already built for release assets, and a couple of representative
  multi-size subsets spanning small/medium/large selections (to exercise the
  combined-STL layout logic at different counts) — not the full cartesian
  product.
- **Render-time/performance is a real, currently-unmeasured risk** for the
  combined single-STL render (Goal 3) in its worst case — up to 6 drawers,
  each with several `text()`+`offset()` calls, 45°-ledges, and engraved gauge
  ticks, plus the cabinet and loose letters, all in one CSG tree, evaluated
  either in Thingiverse's shared render queue or single-threaded in a
  visitor's browser tab. This can't be resolved by design-time judgment; it
  needs to actually be measured early, against the worst case, on a real
  Thingiverse Customizer render and in the Playground. If it turns out too
  slow for either channel, the fallback (not yet built, but a straightforward
  one) is to add a render-target selector (e.g. "which part" dropdown) so a
  visitor generates the cabinet and each drawer as separate renders instead of
  one combined file — a UX regression from Goal 3's "one file," but a
  contained one, not a redesign.

## Approaches considered

1. **Static pre-built matrix + picker page.** Keep the existing Python/
   CadQuery script as-is; a GitHub Actions workflow builds every combination
   ahead of time; the web page is just a list of download links.
   **Rejected as the primary mechanism**: GitHub Actions' `workflow_dispatch`
   requires collaborator (write) access to trigger — a random visitor cannot
   generate a new combination, failing the "anyone can generate their own
   version" goal. (Kept as a *secondary* feature — see Goals #1, GitHub
   Actions release automation.)

2. **Backend-on-demand server.** Keep CadQuery/Python; add a small hosted
   service that runs it per request and streams back files.
   **Rejected**: ongoing hosting/cost/abuse exposure, for no benefit once a
   fully client-side option existed.

3. **Port to JS/replicad (OpenCascade.js/WASM), one implementation, with a
   bespoke web page.** Confirmed fully feasible (font-outline text, 2D offset,
   STEP+STL export, `replicad-cli` for local/CI use, all client-side) and was
   the first chosen approach.
   **Superseded, not rejected on technical grounds**: once STEP export was
   explicitly traded away in favor of reaching Thingiverse too, approach 4
   does everything approach 3 did except STEP export, with a bespoke web page
   to design/build/maintain replaced by embedding an already-built, officially
   maintained one. Keeping STEP meant keeping that extra build work; the
   author chose to drop STEP instead.

4. **OpenSCAD, one implementation, three channels: Thingiverse's native
   Customizer, an embedded official OpenSCAD Playground on GitHub Pages, and
   the native `openscad` CLI for local/CI use.** **Chosen.** Confirmed:
   `text()` renders real font outlines (not faceted — no stair-stepping
   regression from the original CadQuery rebuild's goal), a 45°-underside
   ledge is just a flat linear extrude (also not faceted), and `offset()`
   provides the 2D growth needed for the inlay clearance pocket — so OpenSCAD
   is not a step backward on the geometric quality that motivated the original
   CadQuery rebuild, only on B-rep/STEP export specifically. `openscad-wasm`
   is a real, actively maintained project, and the official OpenSCAD
   Playground (`ochafik.com/openscad2`) already auto-generates a live
   parameter form from the same `// [...]` comment syntax Thingiverse uses,
   with an embeddable mode — meaning no custom web UI needs to be built at
   all, only a correctly-annotated `.scad` file. This is less total build
   effort than approach 3 and reaches Thingiverse natively, at the accepted
   cost of STL-only output.

## What's left to the builder

- Internal file layout (how the drawer/cabinet/ledge/gauge/text helper logic
  is split across included files, given the main-file-only constraint on
  customizable variables). Repo name is settled:
  `parametric-screw-organizer`.
- The exact clearance margin added to each size's head diameter for its gauge
  head-pocket, both width and depth (precedent: `NOTCH_CLEAR = 0.35mm`
  elsewhere in the current design, not necessarily the same value).
- The concrete widget encoding for "which sizes to include" (comma-joined
  string, per-size dropdowns, a bitmask-style vector — Constraints shows one
  working option, not a mandate).
- **Verifying font rendering is acceptable across desktop OpenSCAD, CI, a real
  Thingiverse Customizer render, and the embedded Playground** — flagged above
  as the biggest open technical risk; do this early, before building out the
  rest.
- **Measuring the worst-case combined-render time** (all six sizes, inlay on)
  on a real Thingiverse Customizer render and in the Playground, early — see
  Constraints for the fallback (a render-target selector) if it's too slow.
- Exact layout/spacing rule for arranging the combined STL's disjoint bodies
  side-by-side without overlap.
- Visual framing of the GitHub Pages embed (page copy, instructions, whether
  anything beyond the raw Playground iframe is shown).
- Whether/how the retired Python and replicad-path work is preserved for
  reference (git history, a tag, a branch — not a live deliverable).
- Whether M1 support is ever revisited later — excluded now, not decided as
  permanently out.
