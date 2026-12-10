// End-to-end check of worker.js's actual handleRequest() - fetch-based
// mounting (not tests/harness.mjs's direct-filesystem reads) plus the
// multi-part render + zip pipeline, against a real local HTTP server it
// spawns itself. The one thing this doesn't exercise is the real browser
// Worker message-passing itself (self.onmessage/postMessage) - that still
// needs a real browser.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "../vendor/fflate.js";

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 8098;
const BASE = `http://localhost:${PORT}`;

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
  // Fetch paths are relative to the current page in a real browser;
  // worker.js's fetch("lib/x.scad") etc. need a base URL when run from
  // Node, so fake that with a tiny shim before importing it.
  global.fetch = ((orig) => (url, ...rest) => orig(`${BASE}/${url}`, ...rest))(fetch);

  const { handleRequest, engineOptions } = await import("../worker.js");
  // The vendored engine is a browser build: it fetches its own
  // openscad.wasm relative to itself, which has no meaning here. Hand it
  // the bytes directly so this test can drive the real worker code.
  engineOptions.wasmBinary = fs.readFileSync(path.join(REPO_ROOT, "vendor", "openscad.wasm"));
  const zipped = await handleRequest(["M2"], "yes", (msg) => console.log("status:", msg.text));
  const files = unzipSync(zipped);
  const names = Object.keys(files).sort();
  const expected = ["cabinet.stl", "drawer_M2.stl", "letters_M2.stl"];
  const ok = JSON.stringify(names) === JSON.stringify(expected.sort());
  if (ok) {
    console.log(`PASS worker produces a zip with exactly the expected parts: ${names.join(", ")}`);
    console.log("\n1/1 passed");
    process.exitCode = 0;
  } else {
    console.log(`FAIL expected [${expected.join(", ")}], got [${names.join(", ")}]`);
    console.log("\n0/1 passed");
    process.exitCode = 1;
  }
} finally {
  server.kill();
}
