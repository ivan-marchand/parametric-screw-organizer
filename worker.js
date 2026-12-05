// Background render worker: does the actual engine load + fetch + render
// work off the main thread, so the page stays responsive. Renders each
// selected drawer, the cabinet, and (if inlay=yes) each letter as its own
// separate STL (so the download is a zip of individual parts, not one
// combined file), posting status updates along the way.
import { createOpenSCAD } from "./vendor/openscad-wasm.js";
import { zipSync, strToU8 } from "./vendor/fflate.js";

// Must match lib/drawer.scad's ALL_LENGTHS exactly - the full set of
// selectable lengths, used as handleRequest()'s default when the caller
// (e.g. a direct test) doesn't specify a subset.
const ALL_LENGTHS = ["x4", "x5", "x6", "x8", "x10", "x12", "x14", "x16", "x18", "x20", "x25"];

const LIB_FILES = [
  "constants.scad", "text_metrics_table.scad", "text_labels.scad",
  "ledge.scad", "size_label.scad", "gauge.scad", "drawer.scad", "cabinet.scad",
];
// Must match model.scad's own formulas (CAB_CD, the letter Y-offset) -
// duplicated here rather than parsed out of model.scad, same trade-off as
// tools/generate_text_metrics.mjs duplicating ROWS' structure.
const INCLUDES = `
  include <lib/constants.scad>
  include <lib/text_metrics_table.scad>
  include <lib/text_labels.scad>
  include <lib/ledge.scad>
  include <lib/size_label.scad>
  include <lib/gauge.scad>
  include <lib/drawer.scad>
  include <lib/cabinet.scad>
`;

// Exported (not just used internally) so tests/worker_logic.test.mjs can
// render these exact snippets directly and verify them, without needing
// to simulate the browser Worker message-passing machinery.
export function drawerSource(name, inlay, lengths = ALL_LENGTHS) {
  return `${INCLUDES}\ndrawer(${JSON.stringify(name)}, ${JSON.stringify(inlay)}, ${JSON.stringify(lengths)});`;
}
export function cabinetSource(selectedNames, lengths = ALL_LENGTHS) {
  return `${INCLUDES}
    DRAWER_W = drawer_width(grid_cols(${JSON.stringify(lengths)}));
    DRAWER_D = drawer_depth(grid_rows(${JSON.stringify(lengths)}));
    CAB_CD = DRAWER_D + 0.4;
    translate([0, 0, CAB_CD]) rotate([-90, 0, 0]) cabinet(${JSON.stringify(selectedNames)}, DRAWER_W, DRAWER_D);
  `;
}
export function letterSource(name) {
  // Exact transform verified in model.scad's own letter-placement block -
  // duplicated here, same trade-off as the other per-part formulas above.
  return `${INCLUDES}
    translate([0, -(H / 2 - SIZE_CAP / 2), POCKET]) rotate([-90, 0, 0]) size_label_letter(${JSON.stringify(name)});
  `;
}

async function fetchBytes(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`failed to fetch ${path}: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function fetchCommonFiles() {
  const lib = {};
  for (const name of LIB_FILES) lib[name] = await fetchBytes(`lib/${name}`);
  const font = await fetchBytes("fonts/LiberationSans-Bold.ttf");
  return { lib, font };
}

function mountCommonFiles(inst, { lib, font }) {
  inst.FS.mkdir("/lib");
  for (const name of LIB_FILES) inst.FS.writeFile(`/lib/${name}`, lib[name]);
  inst.FS.mkdir("/fonts");
  inst.FS.writeFile("/fonts/LiberationSans-Bold.ttf", font);
}

// This engine build (openscad-wasm) does not support more than one
// renderToStl() call per instance - confirmed empirically: a second call
// on the same instance fails outright. A fresh instance is created per
// part below instead of reusing one across the whole batch.
async function renderOnePart(source, commonFiles) {
  const oscad = await createOpenSCAD();
  mountCommonFiles(oscad.getInstance(), commonFiles);
  return oscad.renderToStl(source);
}

export async function handleRequest(selectedNames, inlay, post, selectedLengths = ALL_LENGTHS) {
  post({ type: "status", text: "Fetching model files…" });
  const commonFiles = await fetchCommonFiles();

  const parts = []; // [name, scadSource]
  for (const name of selectedNames) parts.push([`drawer_${name}`, drawerSource(name, inlay, selectedLengths)]);
  parts.push(["cabinet", cabinetSource(selectedNames, selectedLengths)]);
  if (inlay === "yes") {
    for (const name of selectedNames) parts.push([`letters_${name}`, letterSource(name)]);
  }

  const zipInput = {};
  for (let i = 0; i < parts.length; i++) {
    const [name, source] = parts[i];
    post({ type: "status", text: `Rendering ${name} (${i + 1} of ${parts.length})…` });
    const stl = await renderOnePart(source, commonFiles);
    zipInput[`${name}.stl`] = strToU8(stl);
  }

  post({ type: "status", text: "Zipping…" });
  return zipSync(zipInput);
}

// Guarded so this file can also be imported under Node (by
// tests/worker_logic.test.mjs) to test drawerSource/cabinetSource/
// letterSource directly - `self` doesn't exist there.
if (typeof self !== "undefined") {
  self.onmessage = async (event) => {
    const { selectedNames, inlay, selectedLengths } = event.data;
    try {
      const zipped = await handleRequest(selectedNames, inlay, (msg) => self.postMessage(msg), selectedLengths);
      self.postMessage({ type: "done", zip: zipped }, [zipped.buffer]);
    } catch (err) {
      self.postMessage({ type: "error", message: err && err.message ? err.message : String(err) });
    }
  };
}
