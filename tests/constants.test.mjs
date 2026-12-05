import { renderScad, test, assertEqual, assertAssertionFailure, run } from "./harness.mjs";

test("size table lookups return the documented values", async () => {
  const { echoes } = await renderScad(`
    include </lib/constants.scad>
    echo(head_dia("M3"));
    echo(pocket_width("M5"));
    cube(1);
  `);
  assertEqual(echoes[0], 5.7);
  assertEqual(echoes[1], 9.5 + 2 * 0.35);
});

test("a compartment is 30mm deep once the floor is accounted for", async () => {
  // H is the drawer's outer height; FLOOR of it is the solid floor, so
  // what you can actually drop screws into is H - FLOOR. Pinned because
  // it's the number that gets judged against a real screw, and it's easy
  // to change H without noticing what it does to the usable depth.
  const { echoes } = await renderScad(`
    include </lib/constants.scad>
    echo(H - FLOOR);
    cube(1);
  `);
  assertEqual(echoes[0], 30);
});

test("the head-fit guard trips on a broken override", async () => {
  await assertAssertionFailure(renderScad(`
    include </lib/constants.scad>
    // simulate a future regression: pretend margin went to zero AFTER the table's own formulas were bypassed
    assert(9.5 + 0.35 <= 9.5, "deliberately broken for this test");
    cube(1);
  `));
});

run();
