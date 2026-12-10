// Self-hosted generator page logic. The actual engine load/fetch/render
// work happens in worker.js (a background Web Worker), so this page stays
// responsive during a render that can take a minute or more.
import { unzipSync } from "./vendor/fflate.js";
import { renderSchematic } from "./schematic.js";

const SIZE_NAMES = ["M1.6", "M2", "M2.5", "M3", "M4", "M5"];
const LENGTH_SUFFIXES = ["x4", "x5", "x6", "x8", "x10", "x12", "x14", "x16", "x18", "x20", "x25"];
// Must match lib/drawer.scad's ALL_EXTRAS, in the same order as the
// extra-N checkboxes in index.html. The leading space is part of the
// label ("M3" + " WASHERS").
const EXTRA_SUFFIXES = [" WASHERS", " NUTS"];

const statusEl = document.getElementById("status");
const spinnerEl = document.getElementById("spinner");
const formEl = document.getElementById("generator-form");
const downloadEl = document.getElementById("download-link");
const generateBtn = document.getElementById("generate-btn");
const viewerEl = document.getElementById("viewer");
const schematicEl = document.getElementById("schematic");
const schematicCaptionEl = document.getElementById("schematic-caption");

function setStatus(text) {
  statusEl.textContent = text;
}

function currentSelectedNames() {
  return SIZE_NAMES.filter((_, i) => document.getElementById(`size-${i}`).checked);
}
function currentSelectedLengths() {
  return LENGTH_SUFFIXES.filter((_, i) => document.getElementById(`length-${i}`).checked);
}
function currentSelectedExtras() {
  return EXTRA_SUFFIXES.filter((_, i) => document.getElementById(`extra-${i}`).checked);
}
function updateSchematic() {
  renderSchematic(
    schematicEl, schematicCaptionEl, currentSelectedNames(),
    currentSelectedLengths(), currentSelectedExtras()
  );
}
for (let i = 0; i < SIZE_NAMES.length; i++) {
  document.getElementById(`size-${i}`).addEventListener("change", updateSchematic);
}
for (let i = 0; i < LENGTH_SUFFIXES.length; i++) {
  document.getElementById(`length-${i}`).addEventListener("change", updateSchematic);
}
for (let i = 0; i < EXTRA_SUFFIXES.length; i++) {
  document.getElementById(`extra-${i}`).addEventListener("change", updateSchematic);
}
updateSchematic();

// The ?v= is a cache-buster, and it is load-bearing rather than
// defensive. index.html is the navigated document so it is always
// refetched, but worker.js is a subresource a browser may reuse from
// cache for as long as its heuristics allow - and a stale worker does not
// fail, it silently renders a model nobody asked for (it ignores
// arguments it does not know about and lets lib/drawer.scad's own
// defaults stand in). That cost real debugging time: drawers kept coming
// out with washers and nuts in them while both boxes were unchecked.
//
// The other direction - a stale PAGE talking to a current worker - is
// caught loudly by requestFromMessage() in worker.js. Between the two,
// the page and the worker can no longer disagree in silence.
const worker = new Worker(`worker.js?v=${Date.now()}`, { type: "module" });

worker.onmessage = async (event) => {
  const { type, text, zip, message } = event.data;
  if (type === "status") {
    setStatus(text);
  } else if (type === "done") {
    spinnerEl.hidden = true;
    const blob = new Blob([zip], { type: "application/zip" });
    downloadEl.href = URL.createObjectURL(blob);
    downloadEl.download = "screw-organizer.zip";
    downloadEl.hidden = false;
    setStatus("Done - click below to download your parts (one STL per drawer/cabinet/letter, zipped).");
    generateBtn.disabled = false;

    // Nice-to-have: show one of the generated parts directly on the page.
    // Not required for the download to work - failures here are shown but
    // don't block it.
    try {
      const files = unzipSync(zip);
      const firstDrawerName = Object.keys(files).find((n) => n.startsWith("drawer_")) || Object.keys(files)[0];
      await showViewer(files[firstDrawerName].buffer, firstDrawerName);
    } catch (err) {
      console.error("3D preview failed (download is unaffected):", err);
    }
  } else if (type === "error") {
    spinnerEl.hidden = true;
    setStatus(`Generation failed: ${message}`);
    generateBtn.disabled = false;
  }
};

worker.onerror = (event) => {
  spinnerEl.hidden = true;
  setStatus(`Generation failed: ${event.message || "unknown worker error"}`);
  generateBtn.disabled = false;
};

formEl.addEventListener("submit", (event) => {
  event.preventDefault();
  const selectedNames = currentSelectedNames();
  const selectedLengths = currentSelectedLengths();
  const selectedExtras = currentSelectedExtras();
  const inlay = document.getElementById("inlay").checked ? "yes" : "no";

  if (selectedNames.length === 0) {
    setStatus("Select at least one screw size.");
    return;
  }
  // Lengths alone are no longer required - a washers-and-nuts-only drawer
  // is a valid choice. Only a completely empty drawer is rejected.
  if (selectedLengths.length === 0 && selectedExtras.length === 0) {
    setStatus("Select at least one length, or washers/nuts.");
    return;
  }

  generateBtn.disabled = true;
  downloadEl.hidden = true;
  viewerEl.hidden = true;
  spinnerEl.hidden = false;
  setStatus("Starting…");
  worker.postMessage({ selectedNames, selectedLengths, selectedExtras, inlay });
});

// Loaded lazily (only once a model exists to show), from a CDN - the only
// place this project loads anything over the network at runtime, besides
// its own same-origin files.
let threeModules;
async function loadThree() {
  if (!threeModules) {
    const [THREE, { STLLoader }, { OrbitControls }] = await Promise.all([
      import("https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js"),
      import("https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/STLLoader.js"),
      import("https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/controls/OrbitControls.js"),
    ]);
    threeModules = { THREE, STLLoader, OrbitControls };
  }
  return threeModules;
}

async function showViewer(stlArrayBuffer, label) {
  const { THREE, STLLoader, OrbitControls } = await loadThree();

  viewerEl.hidden = false;
  viewerEl.textContent = "";
  const width = viewerEl.clientWidth || 600;
  const height = viewerEl.clientHeight || 360;

  const geometry = new STLLoader().parse(stlArrayBuffer);
  geometry.computeBoundingBox();
  geometry.computeVertexNormals();
  const center = new THREE.Vector3();
  geometry.boundingBox.getCenter(center);
  geometry.translate(-center.x, -center.y, -center.z);
  geometry.computeBoundingBox(); // re-center the cached box itself, not just the vertices
  geometry.computeBoundingSphere();
  const size = geometry.boundingBox.getSize(new THREE.Vector3()).length() || 10;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf0f0f0);
  // near/far scaled to the camera's actual distance from the model, not a
  // fixed multiple of `size` - a near:far ratio in the tens of thousands
  // (0.1 to size*20) starves the depth buffer of precision for geometry
  // that's actually far from the camera, which can corrupt large flat
  // surfaces disproportionately more than small nearby detail.
  const camDist = size * 0.8 * Math.sqrt(3);
  const near = Math.max(0.01, camDist - size);
  const far = camDist + size;
  const camera = new THREE.PerspectiveCamera(45, width / height, near, far);
  camera.position.set(size * 0.8, size * 0.8, size * 0.8);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(width, height);
  viewerEl.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
  dirLight.position.set(1, 1, 1);
  scene.add(dirLight);

  // side: DoubleSide - this STL can be a Nef polyhedron with several
  // disjoint shells (box, gauge, loose ledges/labels not quite touching
  // it); CGAL's STL export doesn't always give every shell the same
  // winding, so a front-face-only material can end up culling an entire
  // shell as if it were missing. Rendering both sides avoids that.
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0xd2691e, side: THREE.DoubleSide }));
  scene.add(mesh);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.update();

  document.getElementById("viewer-caption").textContent = `Showing: ${label}`;

  (function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  })();
}
