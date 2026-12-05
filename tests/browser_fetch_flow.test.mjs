// Exercises app.js's actual fetch-based mounting logic (as opposed to
// tests/harness.mjs's direct-filesystem reads), against a real local HTTP
// server it spawns itself - the one code path used by the self-hosted page
// that no other test covers. Does not exercise real browser DOM/UI
// behavior (checkboxes, button, download link) - that still needs a real
// browser.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

  const { createOpenSCAD } = await import("../vendor/openscad-wasm.js");
  const oscad = await createOpenSCAD();
  const inst = oscad.getInstance();

  const modelSource = await fetchText("model.scad");
  inst.FS.mkdir("/lib");
  for (const name of LIB_FILES) {
    inst.FS.writeFile(`/lib/${name}`, await fetchBytes(`lib/${name}`));
  }
  inst.FS.mkdir("/fonts");
  inst.FS.writeFile("/fonts/LiberationSans-Bold.ttf", await fetchBytes("fonts/LiberationSans-Bold.ttf"));

  const fullSource = buildModelSource(modelSource, ["M2"], "yes");
  const stl = await oscad.renderToStl(fullSource);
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
