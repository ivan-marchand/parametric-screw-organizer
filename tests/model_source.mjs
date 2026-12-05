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
export function modelSourceFor(selectedNames, inlay) {
  let src = MODEL_SOURCE;
  for (let i = 0; i < SIZE_NAMES.length; i++) {
    const value = selectedNames.includes(SIZE_NAMES[i]) ? "yes" : "no";
    src = src.replace(new RegExp(`${DROPDOWN_VARS[i]}\\s*= "[a-z]+"`), `${DROPDOWN_VARS[i]} = "${value}"`);
  }
  src = src.replace(/inlay = "[a-z]+"/, `inlay = "${inlay}"`);
  return src;
}

// Convenience matching tests/model.test.mjs's original options-based API.
export function fullModelSource({ allNo = false, inlayNo = false } = {}) {
  const selected = allNo ? [] : ["M2", "M3", "M4"]; // model.scad's own defaults
  return modelSourceFor(selected, inlayNo ? "no" : "yes");
}
