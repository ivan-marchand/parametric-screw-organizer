// Shared helper: builds a variant of the real model.scad's source with a
// specific size selection / inlay setting, by regex-replacing the six
// dropdown defaults and the inlay default - so tests exercise the actual
// shipped file (and its Customizer-variable names), not a reimplementation.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const MODEL_SOURCE = fs.readFileSync(path.join(REPO_ROOT, "model.scad"), "utf8");

export const DROPDOWN_VARS = ["include_M1_6", "include_M2", "include_M2_5", "include_M3", "include_M4", "include_M5"];
export const SIZE_NAMES = ["M1.6", "M2", "M2.5", "M3", "M4", "M5"];

// selectedNames: subset of SIZE_NAMES to turn "yes"; everything else "no".
// inlay: "yes" or "no".
// opts.washers / opts.nuts: the washers/nuts compartments, which are
//   selectable rather than always-on (default true, as model.scad ships).
// opts.lengths: indices into LENGTH_VARS to leave on; null keeps
//   model.scad's own defaults.
export function modelSourceFor(selectedNames, inlay, { washers = true, nuts = true, lengths = null } = {}) {
  let src = MODEL_SOURCE;
  for (let i = 0; i < SIZE_NAMES.length; i++) {
    src = setFlag(src, DROPDOWN_VARS[i], selectedNames.includes(SIZE_NAMES[i]));
  }
  if (lengths !== null) {
    for (let i = 0; i < LENGTH_VARS.length; i++) src = setFlag(src, LENGTH_VARS[i], lengths.includes(i));
  }
  src = setFlag(src, "include_washers", washers);
  src = setFlag(src, "include_nuts", nuts);
  src = src.replace(/inlay = "[a-z]+"/, `inlay = "${inlay}"`);
  return src;
}

export const LENGTH_VARS = ["include_4mm", "include_5mm", "include_6mm", "include_8mm", "include_10mm",
  "include_12mm", "include_14mm", "include_16mm", "include_18mm", "include_20mm", "include_25mm"];

// Throws rather than silently leaving the default in place: a renamed
// Customizer parameter would otherwise turn every test using this helper
// into one that quietly exercises model.scad's defaults instead of the
// selection it asked for.
function setFlag(src, name, on) {
  const re = new RegExp(`${name}\\s*= "[a-z]+"`);
  if (!re.test(src)) throw new Error(`model.scad has no parameter named ${name} - tests/model_source.mjs is out of date`);
  return src.replace(re, `${name} = "${on ? "yes" : "no"}"`);
}

// Convenience matching tests/model.test.mjs's original options-based API.
export function fullModelSource({ allNo = false, inlayNo = false, ...rest } = {}) {
  const selected = allNo ? [] : ["M2", "M3", "M4"]; // model.scad's own defaults
  return modelSourceFor(selected, inlayNo ? "no" : "yes", rest);
}
