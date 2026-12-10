// Dev/test-only tooling - drives the OpenSCAD engine for use by *.test.mjs
// files. Never imported by model.scad or any lib/*.scad file.
//
// The engine is the official OpenSCAD WebAssembly node module, pinned and
// fetched by tools/fetch_test_engine.mjs. It replaced the `openscad-wasm`
// npm package, which is abandoned at 0.0.4 and predates the Manifold
// backend: one drawer render went from ~2m40s to ~0.6s, and the suite
// from hours to minutes. Just as importantly it is the same version
// .github/workflows/release.yml publishes with, so the tests no longer
// validate a different OpenSCAD than the one that builds the STLs.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ENGINE_PATH, engineIsPresent } from "../tools/fetch_test_engine.mjs";

const TESTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.join(TESTS_DIR, "..");
const FONT_PATH = path.join(REPO_ROOT, "fonts", "LiberationSans-Bold.ttf");
const LIB_DIR = path.join(REPO_ROOT, "lib");
const RUNNER = path.join(REPO_ROOT, "tools", "render_scad.mjs");

if (!engineIsPresent()) {
  throw new Error(
    `OpenSCAD test engine missing at ${ENGINE_PATH}\n` +
      `Run: node tools/fetch_test_engine.mjs`
  );
}

// Test snippets are written against an absolute `include </lib/x.scad>`,
// which the previous engine resolved against a virtual filesystem the
// harness mounted. This engine uses NODERAWFS - it reads the real
// filesystem - so `/lib` would mean the host's own root. Rewriting the
// prefix here keeps every test file unchanged.
function resolveIncludes(code) {
  return code.replaceAll("</lib/", `<${LIB_DIR}/`);
}

export async function renderScad(code, { withFont = false, render = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "scad-"));
  const scadPath = path.join(dir, "input.scad");
  const stlPath = path.join(dir, "out.stl");

  // `use <...ttf>` registers the font with the engine, after which
  // text() resolves it by its internal name ("Liberation Sans:style=Bold")
  // exactly as before. The previous engine auto-scanned a /fonts
  // directory instead; this build has no system fontconfig to fall back
  // on, so the font has to be named explicitly.
  const source = (withFont ? `use <${FONT_PATH}>\n` : "") + resolveIncludes(code);
  fs.writeFileSync(scadPath, source);

  // --backend=manifold is the whole point of this engine; without it the
  // renders fall back to CGAL and take minutes each. -o <file>.stl
  // already implies a full render, so `render` needs no separate flag -
  // the option is kept because the test files pass it to say what they
  // mean.
  const args = [RUNNER, ENGINE_PATH, scadPath, stlPath, "--backend=manifold", "--render"];

  const { code: exitCode, output } = await new Promise((resolve) => {
    execFile(process.execPath, args, { maxBuffer: 256 * 1024 * 1024 }, (err, stdout, stderr) => {
      resolve({ code: err ? (err.code ?? 1) : 0, output: `${stdout}\n${stderr}` });
    });
  });

  const echoes = [];
  const warnings = [];
  for (const line of output.split("\n")) {
    const echoMatch = line.match(/ECHO:\s*(.*)$/);
    if (echoMatch) echoes.push(...parseEchoLine(echoMatch[1]));
    if (/WARNING|ERROR/i.test(line)) warnings.push(line);
  }

  if (exitCode !== 0) {
    // A non-zero exit is how both an assert() failure and an empty
    // top-level object arrive. Callers already distinguish them: tests
    // that expect emptiness catch this and treat it as "no geometry",
    // and assertAssertionFailure() expects the rejection.
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error(`openscad exited ${exitCode}\n${output.trim().split("\n").slice(-12).join("\n")}`);
  }

  const stl = fs.readFileSync(stlPath, "utf8");
  fs.rmSync(dir, { recursive: true, force: true });
  return { stl, echoes, warnings };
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
  // Caught live: an echo of an undefined SCAD variable parses to the string
  // "undef", `Math.abs("undef" - 5)` is NaN, and `NaN > tol` is false - so
  // the comparison below passed while comparing against nothing at all. Any
  // non-finite operand is a broken test, not a satisfied one.
  if (!Number.isFinite(actual) || !Number.isFinite(expected)) {
    throw new Error(`assertClose needs two finite numbers, got ${JSON.stringify(actual)} and ${JSON.stringify(expected)}`);
  }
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
