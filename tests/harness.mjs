// Dev/test-only tooling - wraps the openscad-wasm engine for use by *.test.mjs
// files. Never imported by model.scad or any lib/*.scad file.
import { createOpenSCAD } from "openscad-wasm";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TESTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.join(TESTS_DIR, "..");
const FONT_PATH = path.join(REPO_ROOT, "fonts", "LiberationSans-Bold.ttf");
const LIB_DIR = path.join(REPO_ROOT, "lib");

// The engine treats inline code as living at the virtual-FS root (errors
// report "/input.scad"), so a relative `include <../lib/x.scad>` can't
// reach anything - every test snippet must include from an absolute path,
// e.g. `include </lib/constants.scad>`, and this harness mounts the real
// on-disk lib/ directory at that same virtual path before every render.
function mountLib(inst) {
  inst.FS.mkdir("/lib");
  for (const name of fs.readdirSync(LIB_DIR)) {
    inst.FS.writeFile(`/lib/${name}`, fs.readFileSync(path.join(LIB_DIR, name)));
  }
}

export async function renderScad(code, { withFont = false, render = false } = {}) {
  const oscad = await createOpenSCAD();
  const inst = oscad.getInstance();
  mountLib(inst);
  if (withFont) {
    // /fonts/ is a convention this engine auto-scans - confirmed empirically:
    // a font placed there resolves by its own internal name (e.g. "Liberation
    // Sans:style=Bold") with no use<> statement needed anywhere in the
    // rendered script, matching how the official Playground/desktop OpenSCAD
    // auto-bundle Liberation fonts.
    const fontBytes = fs.readFileSync(FONT_PATH);
    inst.FS.mkdir("/fonts");
    inst.FS.writeFile("/fonts/LiberationSans-Bold.ttf", fontBytes);
  }
  const echoes = [];
  const warnings = [];
  const origLog = console.log;
  console.log = (...args) => {
    const line = args.join(" ");
    const echoMatch = line.match(/ECHO:\s*(.*)$/);
    if (echoMatch) echoes.push(...parseEchoLine(echoMatch[1]));
    if (/WARNING|ERROR/i.test(line)) warnings.push(line);
    origLog(...args);
  };
  try {
    // render:true forces a full render pass (not just preview), surfacing
    // CGAL/Manifold manifold warnings the same way `--render` does on the CLI.
    const stl = await oscad.renderToStl(code);
    return { stl, echoes, warnings };
  } finally {
    console.log = origLog;
  }
}

function parseEchoLine(text) {
  // Best-effort split on top-level commas; good enough for the simple
  // number/string/short-list values this project's tests actually echo.
  return text.split(",").map((part) => {
    const trimmed = part.trim();
    if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
    const strMatch = trimmed.match(/^"(.*)"$/);
    if (strMatch) return strMatch[1];
    return trimmed;
  });
}

export function bboxOf(stl) {
  // A combined multi-drawer model can have tens of thousands of vertices -
  // spreading that many values into Math.min(...)/Math.max(...), or into
  // an array via [...matchAll(...)], blows V8's call stack (confirmed
  // live: tests/matrix.test.mjs's "all six sizes" combo threw "Maximum
  // call stack size exceeded" here, after the render itself had already
  // succeeded). A manual scan with regex.exec() has no such limit.
  const re = /vertex ([\-\d.eE]+) ([\-\d.eE]+) ([\-\d.eE]+)/g;
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity, zmin = Infinity, zmax = -Infinity;
  let m;
  while ((m = re.exec(stl)) !== null) {
    const x = Number(m[1]), y = Number(m[2]), z = Number(m[3]);
    if (x < xmin) xmin = x;
    if (x > xmax) xmax = x;
    if (y < ymin) ymin = y;
    if (y > ymax) ymax = y;
    if (z < zmin) zmin = z;
    if (z > zmax) zmax = z;
  }
  return { xmin, xmax, ymin, ymax, zmin, zmax };
}

// Counts vertices falling inside an axis-aligned box - used to check
// orientation (e.g. "does this glyph's heavier part land in the lower
// half of its own z-range") on a deliberately asymmetric test shape,
// since bounding-box dimensions alone cannot distinguish right-side-up
// from upside-down for many shapes.
export function vertexCountInBox(stl, { xmin = -Infinity, xmax = Infinity, ymin = -Infinity, ymax = Infinity, zmin = -Infinity, zmax = Infinity }) {
  const verts = [...stl.matchAll(/vertex ([\-\d.eE]+) ([\-\d.eE]+) ([\-\d.eE]+)/g)].map((m) => m.slice(1, 4).map(Number));
  return verts.filter(([x, y, z]) => x >= xmin && x <= xmax && y >= ymin && y <= ymax && z >= zmin && z <= zmax).length;
}

export async function assertAssertionFailure(renderPromise) {
  try {
    await renderPromise;
  } catch (e) {
    return; // expected
  }
  throw new Error("expected renderToStl to reject (assert() failure), but it resolved");
}

export function assertNoManifoldWarnings(warnings) {
  const bad = warnings.filter((w) => /CGAL|manifold|non-manifold/i.test(w));
  if (bad.length) throw new Error("manifold/CGAL warnings found:\n" + bad.join("\n"));
}

export function assertEqual(actual, expected) {
  if (actual !== expected) {
    throw new Error(`expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

export function assertClose(actual, expected, tol) {
  if (Math.abs(actual - expected) > tol) {
    throw new Error(`expected ~${expected} (tol ${tol}), got ${actual}`);
  }
}

export function assert(cond, msg) {
  if (!cond) throw new Error(msg || "assertion failed");
}

const tests = [];
export function test(name, fn) {
  tests.push({ name, fn });
}

export async function run() {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`PASS ${name}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${name}: ${e.message}`);
    }
  }
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exitCode = failed ? 1 : 0;
}
