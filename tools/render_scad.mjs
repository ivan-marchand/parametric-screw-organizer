// Renders one .scad file to one .stl, as a child process, using the
// pinned engine from tools/fetch_test_engine.mjs. Used by the test
// harness and by .github/workflows/release.yml, so both produce their
// geometry through exactly the same code path.
//
// A separate process per render, rather than one engine reused across a
// whole test file, for two reasons. The engine calls process.exit() when
// callMain() finishes, so it ends the process it runs in either way; and
// a fresh process guarantees one render cannot see another's state, which
// is the same isolation tests/harness.mjs always had (the previous engine
// could not call renderToStl twice on one instance at all).
//
// stdout/stderr pass straight through to the parent, which parses ECHO
// and warning lines out of them. Exit code is the engine's own, so an
// assert() failure or an empty top-level object surfaces as a non-zero
// exit rather than being swallowed.
//
// Usage: node tools/render_scad.mjs <engine.js> <in.scad> <out.stl> [flags...]
import path from "node:path";
import { pathToFileURL } from "node:url";

const [enginePath, scadPath, outPath, ...flags] = process.argv.slice(2);
if (!enginePath || !scadPath || !outPath) {
  console.error("usage: node tools/render_scad.mjs <engine.js> <in.scad> <out.stl> [flags...]");
  process.exit(2);
}

const { default: OpenSCAD } = await import(pathToFileURL(path.resolve(enginePath)).href);
const instance = await OpenSCAD({ noInitialRun: true });

try {
  // This build uses NODERAWFS - it reads and writes the real filesystem
  // directly, so paths are ordinary host paths and nothing needs mounting.
  const code = instance.callMain([scadPath, ...flags, "-o", outPath]);
  process.exit(code ?? 0);
} catch (err) {
  // Emscripten throws ExitStatus rather than returning, for a non-zero
  // exit. Anything else is a genuine crash and keeps its message.
  if (err && typeof err.status === "number") process.exit(err.status);
  console.error(err && err.message ? err.message : String(err));
  process.exit(1);
}
