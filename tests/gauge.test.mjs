import { renderScad, test, assert, assertNoManifoldWarnings, run } from "./harness.mjs";

test("the gauge head-pocket width and depth exceed each size's own head diameter", async () => {
  for (const name of ["M1.6", "M2", "M2.5", "M3", "M4", "M5"]) {
    const { echoes } = await renderScad(`
      include </lib/constants.scad>
      echo(head_dia("${name}"), pocket_width("${name}"), pocket_depth("${name}"));
      cube(1);
    `);
    const [hd, pw, pd] = echoes;
    assert(pw > hd && pd > hd, `${name}: pocket (${pw}x${pd}) does not exceed head ${hd}`);
  }
});

test("gauge renders without CGAL/manifold warnings for the smallest and largest sizes", async () => {
  for (const name of ["M1.6", "M5"]) {
    const { warnings } = await renderScad(`
      include </lib/constants.scad>
      include </lib/text_metrics_table.scad>
      include </lib/text_labels.scad>
      include </lib/gauge.scad>
      gauge("${name}");
    `, { withFont: true, render: true });
    assertNoManifoldWarnings(warnings);
  }
});

run();
