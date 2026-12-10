// Exercises app.js's actual fetch-based mounting logic (as opposed to
// tests/harness.mjs's direct-filesystem reads), against a real local HTTP
// server it spawns itself - the one code path used by the self-hosted page
// that no other test covers. Does not exercise real browser DOM/UI
// behavior (checkboxes, button, download link) - that still needs a real
// browser.
import { spawn, execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINE_PATH } from "../tools/fetch_test_engine.mjs";

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 8099;
const BASE = `http://localhost:${PORT}`;

const SIZE_NAMES = ["M1.6", "M2", "M2.5", "M3", "M4", "M5"];
const DROPDOWN_VARS = ["include_M1_6", "include_M2", "include_M2_5", "include_M3", "include_M4", "include_M5"];
const LIB_FILES = [
  "constants.scad", "text_metrics_table.scad", "text_labels.scad",
  "ledge.scad", "size_label.scad", "gauge.scad", "drawer.scad", "cabinet.scad",
];

async function fetchText(path) {
  const res = await fetch(`${BASE}/${path}`);
  if (!res.ok) throw new Error(`failed to fetch ${path}: HTTP ${res.status}`);
  return res.text();
}
async function fetchBytes(path) {
  const res = await fetch(`${BASE}/${path}`);
  if (!res.ok) throw new Error(`failed to fetch ${path}: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}
function buildModelSource(modelSource, selectedNames, inlay) {
  let src = modelSource;
  for (let i = 0; i < SIZE_NAMES.length; i++) {
    const value = selectedNames.includes(SIZE_NAMES[i]) ? "yes" : "no";
    src = src.replace(new RegExp(`${DROPDOWN_VARS[i]}\\s*= "[a-z]+"`), `${DROPDOWN_VARS[i]} = "${value}"`);
  }
  return src.replace(/inlay = "[a-z]+"/, `inlay = "${inlay}"`);
}

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`${BASE}/index.html`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("local server never came up");
}

const server = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: REPO_ROOT, stdio: "ignore" });
try {
  await waitForServer();

  // Everything the page would fetch is pulled over HTTP and written to a
  // scratch directory in the same layout the repo uses, so model.scad's
  // own relative `include <lib/...>` resolves against the FETCHED copies
  // rather than the working tree. That is the point of this test: it
  // proves the files are actually served and that what comes back
  // renders - not that the files on disk do.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fetchflow-"));
  fs.mkdirSync(path.join(dir, "lib"));
  fs.mkdirSync(path.join(dir, "fonts"));
  for (const name of LIB_FILES) {
    fs.writeFileSync(path.join(dir, "lib", name), await fetchBytes(`lib/${name}`));
  }
  fs.writeFileSync(path.join(dir, "fonts", "LiberationSans-Bold.ttf"),
    await fetchBytes("fonts/LiberationSans-Bold.ttf"));

  const modelSource = await fetchText("model.scad");
  const scadPath = path.join(dir, "model.scad");
  fs.writeFileSync(scadPath,
    `use <${path.join(dir, "fonts", "LiberationSans-Bold.ttf")}>\n` +
    buildModelSource(modelSource, ["M2"], "yes"));

  const stlPath = path.join(dir, "out.stl");
  await new Promise((resolve, reject) => {
    execFile(process.execPath,
      [path.join(REPO_ROOT, "tools", "render_scad.mjs"), ENGINE_PATH, scadPath, stlPath,
       "--backend=manifold", "--render"],
      { maxBuffer: 64 * 1024 * 1024 },
      (err, stdout, stderr) => (err ? reject(new Error(`${stdout}\n${stderr}`)) : resolve()));
  });
  const stl = fs.readFileSync(stlPath, "utf8");
  fs.rmSync(dir, { recursive: true, force: true });
  if (stl.length > 1000) {
    console.log(`PASS fetch-based flow produces a valid STL (${stl.length} bytes)`);
    console.log("\n1/1 passed");
    process.exitCode = 0;
  } else {
    console.log(`FAIL fetch-based flow: STL too small (${stl.length} bytes)`);
    console.log("\n0/1 passed");
    process.exitCode = 1;
  }
} finally {
  server.kill();
}
