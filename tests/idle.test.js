import { idleDeadline } from "../public/idle.js";
import test from "node:test";
import assert from "node:assert/strict";
test("activity extends the timer but resumed input cannot bypass a missed deadline", () => {
  let now = 0,
    locks = 0;
  const idle = idleDeadline(
    () => locks++,
    () => now,
  );
  idle.start(100);
  now = 90;
  idle.activity();
  now = 120;
  idle.check();
  assert.equal(locks, 0);
  now = 200;
  assert(idle.activity());
  idle.check();
  assert.equal(locks, 1);
  idle.start(0);
  now = 999;
  assert(!idle.activity());
  assert.equal(locks, 1);
});
