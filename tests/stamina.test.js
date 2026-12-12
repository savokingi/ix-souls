import assert from "node:assert/strict";
import test from "node:test";
import { createPlayer, stepPlayer, WALK_SPEED, RUN_SPEED } from "../src/physics.js";

const dt = 1 / 120;
const floor = { id: "floor", x: 0, w: 50000, y: 120 };
const switches = new Set();
const sprint = { right: true, run: true };
function step(cat, input = {}, seconds = dt, surfaces = [floor]) {
  for (let frame = 0; frame < Math.round(seconds / dt); frame++)
    stepPlayer(cat, input, dt, surfaces, switches);
}

test("starting and changing from a walk to a sprint build acceleration over several strides", () => {
  const cat = createPlayer(500, floor.y);
  step(cat, sprint);
  const first = cat.accel;
  const firstSpeed = cat.vx;
  step(cat, sprint, 0.1);
  assert.ok(cat.accel > first * 1.3);
  assert.ok(cat.vx > firstSpeed && cat.vx < RUN_SPEED / 3);
  step(cat, sprint, 0.8);
  assert.ok(cat.vx > RUN_SPEED - 5);

  const walking = createPlayer(500, floor.y);
  step(walking, { right: true }, 1.2);
  assert.ok(walking.vx > WALK_SPEED - 1);
  step(walking, sprint);
  const transition = walking.accel;
  step(walking, sprint, 0.1);
  assert.ok(walking.accel > transition * 1.3);
  assert.ok(walking.vx < WALK_SPEED + 60);
});

test("short bursts use little stamina and sustained effort builds through brief interruptions", () => {
  const cat = createPlayer(500, floor.y);
  step(cat, sprint, 1);
  const burstCost = 1 - cat.stamina;
  assert.ok(burstCost > 0 && burstCost < 0.04);

  step(cat, sprint, 3);
  const staminaAtFour = cat.stamina;
  step(cat, sprint, 1);
  const staminaAtFive = cat.stamina;
  assert.ok(staminaAtFour - staminaAtFive > 2 * burstCost);

  step(cat, {}, 0.3);
  assert.equal(cat.stamina, staminaAtFive);
  step(cat, sprint, 1);
  assert.ok(staminaAtFive - cat.stamina > 2 * burstCost);
});

test("holding a direction on touch builds a sprint and a new press starts at a walk", () => {
  const cat = createPlayer(500, floor.y);
  const held = { right: true, autoRun: true };
  step(cat, held, 0.4);
  assert.ok(cat.vx > 145 && cat.vx < WALK_SPEED);
  assert.equal(cat.stamina, 1);
  let speed = cat.vx;
  for (let frame = 0; frame < 110; frame++) {
    step(cat, held);
    assert.ok(cat.vx >= speed, "the gait change does not interrupt acceleration");
    speed = cat.vx;
  }
  assert.ok(cat.vx > 310);
  assert.ok(cat.stamina < 1);
  step(cat, {}, 0.3);
  step(cat, held, 0.35);
  assert.ok(cat.vx < WALK_SPEED);
  step(cat, { ...held, slow: true }, 1.4);
  assert.ok(cat.vx <= 101);
  step(cat, held, 0.35);
  assert.ok(cat.vx < WALK_SPEED);
});

test("sprinting drains reserves, slows progressively and needs recovery before resuming", () => {
  const cat = createPlayer(500, floor.y);
  let exhausted = false;
  let beforeExhaustion = 0;
  for (let frame = 0; frame < 20 / dt; frame++) {
    step(cat, sprint);
    if (cat.exhausted) { exhausted = true; break; }
    beforeExhaustion = cat.vx;
  }
  assert.ok(exhausted);
  assert.ok(beforeExhaustion < RUN_SPEED - 50);
  assert.ok(cat.stamina <= 0.01 && cat.fatigue > 0.85);
  step(cat, sprint, 0.6);
  assert.ok(cat.vx < WALK_SPEED + 2);
  assert.equal(cat.exhausted, true);
  step(cat, {}, 1);
  assert.equal(cat.exhausted, true, "a few recovered points cannot restart sprinting");
  step(cat, {}, 5);
  assert.equal(cat.stamina, 1);
  assert.equal(cat.exhausted, false);
  step(cat, sprint, 1);
  assert.ok(cat.vx > RUN_SPEED - 4);
});

test("ordinary walking and holding sprint at rest do not consume stamina", () => {
  const cat = createPlayer(500, floor.y);
  step(cat, { right: true }, 12);
  assert.equal(cat.stamina, 1);
  step(cat, {}, 1);
  step(cat, { run: true }, 12);
  assert.equal(cat.stamina, 1);
  assert.equal(cat.vx, 0);
  step(cat, { right: true, slow: true, run: true }, 4);
  assert.equal(cat.stamina, 1);
  assert.ok(cat.vx <= 100);
});

test("sprinting against a solid wall spends no stamina and clears the running effort", () => {
  const cat = createPlayer(500, floor.y);
  const wall = { id: "wall", x: 600, w: 200, y: 0, type: "stone" };
  step(cat, sprint, 2, [floor, wall]);
  assert.equal(cat.x, wall.x - 16);
  assert.equal(cat.vx, 0);
  assert.equal(cat.drive, 0);
  const stamina = cat.stamina;
  step(cat, sprint, 3, [floor, wall]);
  assert.ok(cat.stamina >= stamina);
});

test("rest recovers faster than walking and recovery cannot start immediately after effort", () => {
  const resting = Object.assign(createPlayer(500, floor.y), { stamina: 0.4, recovery: 0.85 });
  const walking = structuredClone(resting);
  step(resting, {}, 0.5);
  step(walking, { right: true }, 0.5);
  assert.equal(resting.stamina, 0.4);
  assert.equal(walking.stamina, 0.4);
  step(resting, {}, 2);
  step(walking, { right: true }, 2);
  assert.ok(resting.stamina > walking.stamina + 0.1);
});

test("fatigue never disables the jump or changes its height and jumping costs effort", () => {
  function jump(stamina, exhausted) {
    const cat = Object.assign(createPlayer(500, floor.y), { stamina, exhausted });
    const launch = stepPlayer(cat, { jumpPressed: true, jump: true }, dt, [floor], switches);
    assert.equal(launch.jumped, true);
    let highest = cat.y;
    while (!cat.grounded) {
      step(cat, { jump: true });
      highest = Math.min(highest, cat.y);
    }
    return { highest, stamina: cat.stamina };
  }
  const fresh = jump(1, false);
  const tired = jump(0, true);
  assert.equal(fresh.highest, tired.highest);
  assert.ok(fresh.stamina < 0.97);
});

test("being airborne or hanging cannot refill stamina", () => {
  const cat = Object.assign(createPlayer(500, -2000), { grounded: false, coyote: 0, stamina: 0.4 });
  step(cat, {}, 1, []);
  assert.equal(cat.stamina, 0.4);
  const roof = { id: "roof", x: 350, w: 400, y: 72 };
  Object.assign(cat, { x: 326, y: 124, motion: "hang", ledge: { x: 350, y: 72, dir: 1, platformId: "roof" }, hangStart: { x: 326, y: 124 } });
  step(cat, {}, 2, [roof]);
  assert.equal(cat.stamina, 0.4);
});

test("the world boundary stops velocity as well as position", () => {
  const cat = createPlayer(28, floor.y);
  step(cat, { left: true, run: true }, 2);
  assert.equal(cat.x, 28);
  assert.equal(cat.vx, 0);
  assert.equal(cat.stamina, 1);
});
