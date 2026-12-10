// Downloads the OpenSCAD engine the test suite runs against, into a
// gitignored .engine/ directory. Run once locally; CI runs it every time.
//
//   node tools/fetch_test_engine.mjs
//
// Why not the `openscad-wasm` npm package: it is abandoned at 0.0.4 (last
// published July 2025) and predates the Manifold backend, so every render
// is full CGAL. A single drawer takes ~2m40s there and ~0.6s here - the
// whole suite went from hours to minutes. It was also five years behind
// the engine .github/workflows/release.yml publishes with, so the tests
// were validating against a different OpenSCAD than the one that builds
// the released STLs. This is the same version as that pin, on purpose.
//
// Why not vendored into the repo like vendor/openscad-wasm.js: that build
// is needed by end users loading the page, so it has to ship. This one is
// a development dependency and would just be another 14MB in every clone.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const ENGINE_DIR = path.join(REPO_ROOT, ".engine");
export const ENGINE_PATH = path.join(ENGINE_DIR, "openscad.js");

// Pinned by checksum, and to a GitHub release asset rather than a
// files.openscad.org snapshot - that directory is a rotating ~5-week
// window, so a pinned snapshot URL eventually 404s. Keep this in step
// with OPENSCAD_VERSION in .github/workflows/release.yml: the point is
// that tests and releases use one engine.
const VERSION = "openscad-2026.11-RC0";
const ASSET = "OpenSCAD-2026.11-RC0-WebAssembly-node-module.zip";
const SHA256 = "02d2737b11adc873629e3b106c58fa5763e65ad12646ec147bd1af1c05c781d5";
const URL = `https://github.com/openscad/openscad/releases/download/${VERSION}/${ASSET}`;

export function engineIsPresent() {
  return fs.existsSync(ENGINE_PATH) && fs.statSync(ENGINE_PATH).size > 1_000_000;
}

async function main() {
  if (engineIsPresent()) {
    console.log(`engine already present: ${ENGINE_PATH}`);
    return;
  }
  fs.mkdirSync(ENGINE_DIR, { recursive: true });
  const zipPath = path.join(ENGINE_DIR, ASSET);

  console.log(`downloading ${URL}`);
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());

  // Verified before anything is unpacked or executed. An engine that
  // silently became something else would be a very bad way to find out
  // the tests are lying.
  const got = createHash("sha256").update(bytes).digest("hex");
  if (got !== SHA256) {
    throw new Error(`checksum mismatch for ${ASSET}\n  expected ${SHA256}\n  got      ${got}`);
  }
  fs.writeFileSync(zipPath, bytes);
  execFileSync("unzip", ["-o", "-q", zipPath, "-d", ENGINE_DIR], { stdio: "inherit" });
  fs.rmSync(zipPath);

  // The zip holds openscad.js inside a directory; normalise the location
  // so callers have one path to depend on.
  if (!fs.existsSync(ENGINE_PATH)) {
    const found = fs.readdirSync(ENGINE_DIR, { recursive: true })
      .map((p) => path.join(ENGINE_DIR, p))
      .find((p) => p.endsWith("openscad.js"));
    if (!found) throw new Error(`no openscad.js found inside ${ASSET}`);
    fs.renameSync(found, ENGINE_PATH);
  }
  console.log(`engine ready: ${ENGINE_PATH} (${(fs.statSync(ENGINE_PATH).size / 1e6).toFixed(1)} MB)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
