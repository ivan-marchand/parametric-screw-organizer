// Reads the STL produced by tools/fit_check.scad and decides whether the
// drawer and the cabinet actually fit each other. Exits non-zero if they
// do not, so .github/workflows/release.yml refuses to publish parts that
// would have to be forced, filed, or reprinted.
//
// Touching is not overlapping, and this joint is MEANT to touch: the
// drawer hangs by resting its groove ceilings on the rail tops, which
// makes those two faces exactly coincident, and CGAL/Manifold emit that
// contact as a zero-thickness sheet. Real interference always has extent
// in all three axes, so a result that is flat in any one of them is
// contact and nothing more. Same rule as tests/fit.test.mjs, which also
// records what this does and does not catch.
//
// Usage: node tools/check_fit_stl.mjs <fit.stl>
import fs from "node:fs";

const path = process.argv[2];
if (!path) {
  console.error("usage: node tools/check_fit_stl.mjs <fit.stl>");
  process.exit(2);
}

// A MISSING file is a plumbing failure, never a pass. OpenSCAD writes
// nothing both when the intersection is empty (the ideal outcome) and
// when it fails outright, so treating "no file" as success would turn any
// broken render into a silent all-clear on the one check standing between
// a geometry bug and a published release. The caller is responsible for
// telling those apart - see the fit-check step in release.yml, which
// reads OpenSCAD's own log and creates an empty file only for the
// legitimately-empty case.
if (!fs.existsSync(path)) {
  console.error(`FIT ERROR - ${path} does not exist; the fit check did not run`);
  process.exit(2);
}
// An EMPTY file means the render ran and the two solids share nothing.
if (fs.statSync(path).size === 0) {
  console.log("FIT ok - drawer and cabinet share no geometry at all");
  process.exit(0);
}

const stl = fs.readFileSync(path, "utf8");
// Scanned with exec() rather than matchAll()+spread: a large intersection
// can hold tens of thousands of vertices, and spreading that many values
// into Math.min blows the call stack (hit for real in tests/harness.mjs).
const re = /vertex\s+([-\d.eE+]+)\s+([-\d.eE+]+)\s+([-\d.eE+]+)/g;
let xmin = Infinity, xmax = -Infinity;
let ymin = Infinity, ymax = -Infinity;
let zmin = Infinity, zmax = -Infinity;
let count = 0;
let m;
while ((m = re.exec(stl)) !== null) {
  const x = +m[1], y = +m[2], z = +m[3];
  if (x < xmin) xmin = x;
  if (x > xmax) xmax = x;
  if (y < ymin) ymin = y;
  if (y > ymax) ymax = y;
  if (z < zmin) zmin = z;
  if (z > zmax) zmax = z;
  count++;
}

if (count === 0) {
  console.log("FIT ok - drawer and cabinet share no geometry at all");
  process.exit(0);
}

const dx = xmax - xmin, dy = ymax - ymin, dz = zmax - zmin;
const FLAT = 1e-3;
if (dx < FLAT || dy < FLAT || dz < FLAT) {
  const axis = dx < FLAT ? "x" : dy < FLAT ? "y" : "z";
  console.log(`FIT ok - contact only (${count} vertices, flat in ${axis}); the drawer rests on the rails here`);
  process.exit(0);
}

console.error(
  `FIT FAILED - drawer and cabinet share solid volume at the seated position:\n` +
    `  ${dx.toFixed(3)} x ${dy.toFixed(3)} x ${dz.toFixed(3)} mm\n` +
    `  x=[${xmin.toFixed(2)}, ${xmax.toFixed(2)}]  ` +
    `y=[${ymin.toFixed(2)}, ${ymax.toFixed(2)}]  ` +
    `z=[${zmin.toFixed(2)}, ${zmax.toFixed(2)}]\n` +
    `  (${count} vertices) - these parts would not go together.`
);
process.exit(1);
