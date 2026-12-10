// Background render worker: does the actual engine load + fetch + render
// work off the main thread, so the page stays responsive. Renders each
// selected drawer, the cabinet, and (if inlay=yes) each letter as its own
// separate STL (so the download is a zip of individual parts, not one
// combined file), posting status updates along the way.
import OpenSCAD from "./vendor/openscad.js";
import { zipSync, strToU8 } from "./vendor/fflate.js";

// Must match lib/drawer.scad's ALL_LENGTHS exactly - the full set of
// selectable lengths, used as handleRequest()'s default when the caller
// (e.g. a direct test) doesn't specify a subset.
const ALL_LENGTHS = ["x4", "x5", "x6", "x8", "x10", "x12", "x14", "x16", "x18", "x20", "x25"];
// Must match lib/drawer.scad's ALL_EXTRAS exactly, same trade-off. The
// leading space is part of each label ("M3" + " WASHERS").
const ALL_EXTRAS = [" WASHERS", " NUTS"];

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
export function drawerSource(name, inlay, lengths = ALL_LENGTHS, extras = ALL_EXTRAS) {
  return `${INCLUDES}\ndrawer(${JSON.stringify(name)}, ${JSON.stringify(inlay)}, ${JSON.stringify(lengths)}, ${JSON.stringify(extras)});`;
}
export function cabinetSource(selectedNames, lengths = ALL_LENGTHS, extras = ALL_EXTRAS) {
  return `${INCLUDES}
    DRAWER_W = drawer_width(grid_cols(${JSON.stringify(lengths)}, ${JSON.stringify(extras)}));
    DRAWER_D = drawer_depth(grid_rows(${JSON.stringify(lengths)}, ${JSON.stringify(extras)}));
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

// cache: "no-cache" forces a revalidation on every fetch instead of
// letting the browser serve these from its own cache. That is not
// belt-and-braces, it is correctness: these .scad files ARE the model, so
// a stale one does not fail, it quietly builds something else. An older
// lib/drawer.scad takes three parameters, so the extras argument is
// dropped and washers/nuts come back whether or not they were asked for -
// which is exactly how this was found. "no-cache" still costs only a 304
// when the file is unchanged, so the saving is kept and the hazard isn't.
//
// Exported so tests can verify the cache mode, which is the whole point
// of this function and invisible from its output.
export async function fetchBytes(path) {
  const res = await fetch(path, { cache: "no-cache" });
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

// A fresh instance per part: the engine calls exit() when callMain()
// returns, which leaves its runtime unusable for a second render.
//
// --backend=manifold is the reason this is worth doing at all. The
// previous vendored build predated Manifold, so every part was a full
// CGAL render - minutes each, for a page that renders one part per
// selected size plus a cabinet. Measured on the same drawer: 2m40s
// before, ~0.6s after.
// The engine resolves its own openscad.wasm relative to this file, which
// it can only do in a browser - outside one it has no way to read the
// binary at all. tests/worker_fetch_flow.test.mjs runs this module under
// Node to exercise handleRequest() end to end, and hands the bytes in
// through here. Empty in the browser, where the loader does its own job.
export const engineOptions = {};

async function renderOnePart(source, commonFiles) {
  const log = [];
  const instance = await OpenSCAD({
    ...engineOptions,
    noInitialRun: true,
    print: (line) => log.push(line),
    printErr: (line) => log.push(line),
  });
  mountCommonFiles(instance, commonFiles);
  // `use <...ttf>` registers the font, after which text() resolves it by
  // its internal name. Added here rather than in INCLUDES so the
  // exported source builders stay independent of how fonts are mounted -
  // tests/worker_logic.test.mjs renders those same strings through a
  // different engine with a different font path.
  instance.FS.writeFile("/part.scad", `use </fonts/LiberationSans-Bold.ttf>\n${source}`);

  let status = 0;
  try {
    status = instance.callMain(["/part.scad", "--backend=manifold", "--render", "-o", "/part.stl"]) ?? 0;
  } catch (err) {
    // Emscripten signals a non-zero exit by throwing ExitStatus rather
    // than returning it.
    status = err && typeof err.status === "number" ? err.status : 1;
  }
  if (status !== 0) {
    throw new Error(`OpenSCAD exited ${status}: ${log.slice(-6).join(" | ") || "no output"}`);
  }
  return instance.FS.readFile("/part.stl", { encoding: "utf8" });
}

export async function handleRequest(selectedNames, inlay, post, selectedLengths = ALL_LENGTHS, selectedExtras = ALL_EXTRAS) {
  // Echoed back to the page so the selection the worker ACTUALLY received
  // is visible on screen. A page/worker mismatch used to be invisible
  // until you inspected the finished STL; now it shows up in the status
  // line before any rendering starts.
  const extrasText = selectedExtras.length ? selectedExtras.map((e) => e.trim().toLowerCase()).join(" + ") : "none";
  const lengthsText = selectedLengths.length ? selectedLengths.map((l) => l.replace(/^x/, "")).join(", ") + "mm" : "none";
  post({ type: "status", text: `Selected - sizes: ${selectedNames.join(", ")}; lengths: ${lengthsText}; washers/nuts: ${extrasText}` });
  post({ type: "status", text: "Fetching model files…" });
  const commonFiles = await fetchCommonFiles();

  const parts = []; // [name, scadSource]
  for (const name of selectedNames) parts.push([`drawer_${name}`, drawerSource(name, inlay, selectedLengths, selectedExtras)]);
  parts.push(["cabinet", cabinetSource(selectedNames, selectedLengths, selectedExtras)]);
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

// The page and this worker are two files the browser fetches and caches
// SEPARATELY. index.html is the navigated document and is always
// refetched, but app.js and worker.js are subresources with no
// Cache-Control of their own, so a browser can quite legitimately run a
// fresh page against a stale worker. Found live exactly that way: drawers
// came out with washers and nuts in them while both boxes were unchecked,
// because the cached worker ignored the extras argument and left SCAD's
// own `extras = ALL_EXTRAS` default to stand in.
//
// So the message boundary refuses to guess. Every selection must be
// present and be a list; a missing one means the two sides disagree about
// the protocol, and that has to be visible rather than silently producing
// a model nobody asked for.
export function requestFromMessage(data) {
  for (const field of ["selectedNames", "selectedLengths", "selectedExtras"]) {
    if (!Array.isArray(data[field])) {
      throw new Error(
        `the page sent no ${field} - page and worker are at different versions; reload the page (shift-reload) to pick up the current scripts`
      );
    }
  }
  if (data.inlay !== "yes" && data.inlay !== "no") {
    throw new Error(`inlay must be "yes" or "no", got ${JSON.stringify(data.inlay)} - reload the page`);
  }
  return data;
}

// Guarded so this file can also be imported under Node (by
// tests/worker_logic.test.mjs) to test drawerSource/cabinetSource/
// letterSource directly - `self` doesn't exist there.
if (typeof self !== "undefined") {
  self.onmessage = async (event) => {
    try {
      const { selectedNames, inlay, selectedLengths, selectedExtras } = requestFromMessage(event.data);
      const zipped = await handleRequest(selectedNames, inlay, (msg) => self.postMessage(msg), selectedLengths, selectedExtras);
      self.postMessage({ type: "done", zip: zipped }, [zipped.buffer]);
    } catch (err) {
      self.postMessage({ type: "error", message: err && err.message ? err.message : String(err) });
    }
  };
}
