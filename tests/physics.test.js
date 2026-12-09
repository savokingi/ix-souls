import assert from "node:assert/strict";
import test from "node:test";
import { createLevel } from "../src/level.js";
import { createPlayer, stepPlayer,WALK_SPEED,RUN_SPEED } from "../src/physics.js";

const dt = 1 / 120;
const ground = { id: "ground", x: 0, w: 200, y: 120 };
const noSwitches = new Set();
const { platforms } = createLevel();

function advanceUntil(
  predicate,
  player,
  input,
  surfaces,
  switches = noSwitches,
) {
  for (let frame = 0; frame < 240 && !predicate(player); frame++) {
    stepPlayer(player, input, dt, surfaces, switches);
  }
  assert.ok(
    predicate(player),
    "Expected movement within two seconds of simulation",
  );
}

test("the cat accelerates into a walk, transitions into a sprint and coasts to a stop", () => {
  const floor = { ...ground, w: 2400 };
  const cat = createPlayer(300, floor.y);
  const right = { right: true };
  stepPlayer(cat, right, dt, [floor], noSwitches);
  assert.ok(cat.vx > 0 && cat.vx < 30);
  assert.ok(cat.accel > 0);

  advanceUntil((p) => p.vx > WALK_SPEED-1, cat, right, [floor]);
  assert.ok(cat.vx <= WALK_SPEED);
  stepPlayer(cat, { ...right, run: true }, dt, [floor], noSwitches);
  assert.ok(cat.vx > WALK_SPEED && cat.vx < WALK_SPEED+30);
  advanceUntil((p) => p.vx > 317, cat, { ...right, run: true }, [floor]);
  assert.ok(cat.vx <= RUN_SPEED);

  stepPlayer(cat, right, dt, [floor], noSwitches);
  assert.ok(cat.vx > 300 && cat.vx < 318);
  assert.ok(cat.accel < 0);
  const x = cat.x;
  stepPlayer(cat, {}, dt, [floor], noSwitches);
  assert.ok(cat.x > x && cat.vx > 0);
  advanceUntil((p) => p.vx === 0, cat, {}, [floor]);
  assert.equal(cat.dir, 1);
});

test("reversing direction brakes before the cat turns and moves back", () => {
  const floor = { ...ground, w: 2400 };
  const cat = createPlayer(300, floor.y);
  advanceUntil((p) => p.vx > WALK_SPEED-5, cat, { right: true }, [floor]);
  const start = cat.x;
  let turned = false;
  for (let frame = 0; frame < 60 && !turned; frame++) {
    stepPlayer(cat, { left: true }, dt, [floor], noSwitches);
    if (cat.vx > 0) assert.equal(cat.dir, 1);
    if (cat.dir === -1) {
      assert.ok(cat.vx < 0);
      turned = true;
    }
  }
  assert.ok(turned);
  assert.ok(cat.x > start);
});

test("a jump lifts the cat and it settles back onto the platform", () => {
  const cat = createPlayer(90, ground.y);
  const start = stepPlayer(
    cat,
    { jumpPressed: true, jump: true },
    dt,
    [ground],
    noSwitches,
  );
  assert.equal(start.jumped, true);
  assert.ok(cat.y < ground.y);
  assert.equal(cat.grounded, false);

  let impact = 0;
  for (let frame = 0; frame < 240 && !cat.grounded; frame++) {
    const result = stepPlayer(cat, { jump: true }, dt, [ground], noSwitches);
    assert.equal(result.jumped, false);
    impact = Math.max(impact, result.landed);
  }
  assert.equal(cat.grounded, true);
  assert.equal(cat.platform, ground.id);
  assert.equal(cat.y, ground.y);
  assert.equal(cat.vy, 0);
  assert.ok(impact > 0);
});

test("releasing jump early produces a lower and shorter arc", () => {
  function measure(held) {
    const cat = createPlayer(90, ground.y);
    let highest = cat.y;
    let flight = 0;
    do {
      stepPlayer(
        cat,
        { jumpPressed: flight === 0, jump: flight === 0 || held },
        dt,
        [ground],
        noSwitches,
      );
      highest = Math.min(highest, cat.y);
      flight++;
    } while (!cat.grounded && flight < 240);
    assert.equal(cat.platform, ground.id);
    return { rise: ground.y - highest, flight };
  }

  const short = measure(false);
  const held = measure(true);
  assert.ok(short.rise > 0);
  assert.ok(held.rise > short.rise + 40);
  assert.ok(held.flight > short.flight);
});

test("a jump shortly after leaving the edge works, but the grace period expires", () => {
  function leaveEdge() {
    const cat = createPlayer(145, ground.y);
    advanceUntil((player) => !player.grounded, cat, { right: true }, [ground]);
    return cat;
  }

  const early = leaveEdge();
  for (let frame = 0; frame < 4; frame++) {
    stepPlayer(early, { right: true }, dt, [ground], noSwitches);
  }
  const earlyJump = stepPlayer(
    early,
    { right: true, jumpPressed: true, jump: true },
    dt,
    [ground],
    noSwitches,
  );
  assert.equal(earlyJump.jumped, true);
  assert.ok(early.vy < 0);

  const late = leaveEdge();
  for (let frame = 0; frame < 20; frame++) {
    stepPlayer(late, { right: true }, dt, [ground], noSwitches);
  }
  const lateJump = stepPlayer(
    late,
    { right: true, jumpPressed: true, jump: true },
    dt,
    [ground],
    noSwitches,
  );
  assert.equal(lateJump.jumped, false);
  assert.ok(late.vy > 0);
});

test("a jump pressed just before landing is buffered", () => {
  const cat = Object.assign(createPlayer(90, ground.y - 7), {
    grounded: false,
    motion: "air",
    vy: 110,
    coyote: 0,
  });
  const held = { jump: true };
  const early = stepPlayer(
    cat,
    { ...held, jumpPressed: true },
    dt,
    [ground],
    noSwitches,
  );
  assert.equal(early.jumped, false);
  advanceUntil((p) => p.grounded, cat, held, [ground]);
  assert.equal(stepPlayer(cat, held, dt, [ground], noSwitches).jumped, true);
  assert.ok(cat.vy < 0);
});

test("walking off an edge gives way to a fall and landing on a lower surface", () => {
  const lower = { id: "lower", x: 260, w: 160, y: 180 };
  const surfaces = [ground, lower];
  const cat = createPlayer(145, ground.y);
  const input = { right: true };
  advanceUntil(
    (player) => !player.grounded && player.y > ground.y,
    cat,
    input,
    surfaces,
  );
  assert.equal(cat.platform, null);
  assert.ok(cat.vy > 0);

  advanceUntil((player) => player.grounded, cat, input, surfaces);
  assert.equal(cat.platform, lower.id);
  assert.equal(cat.y, lower.y);
});

const highRoof = { id: "roof", x: 350, w: 150, y: 72, type: "roof" };
const towardRoof = { right: true };

function catchRoof() {
  const cat = createPlayer(60, ground.y);
  const surfaces = [ground, highRoof];
  advanceUntil((p) => p.x >= 185, cat, towardRoof, surfaces);
  const jump = stepPlayer(
    cat,
    { ...towardRoof, jump: true, jumpPressed: true },
    dt,
    surfaces,
    noSwitches,
  );
  assert.equal(jump.jumped, true);
  advanceUntil(
    (p) => p.motion === "hang",
    cat,
    { ...towardRoof, jump: true },
    surfaces,
  );
  return cat;
}

test("a slightly short jump catches a reachable edge and hangs indefinitely without input", () => {
  const cat = catchRoof();
  assert.deepEqual(cat.ledge, {
    x: highRoof.x,
    y: highRoof.y,
    dir: 1,
    platformId: highRoof.id,
  });
  assert.equal(cat.grounded, false);
  assert.equal(cat.platform, null);
  assert.ok(cat.x < highRoof.x && cat.y > highRoof.y);

  for (let frame = 0; frame < 240; frame++) {
    stepPlayer(cat, {}, dt, [ground, highRoof], noSwitches);
  }
  const { x, y } = cat;
  stepPlayer(cat, {}, dt, [ground, highRoof], noSwitches);
  assert.equal(cat.motion, "hang");
  assert.equal(cat.x, x);
  assert.equal(cat.y, y);
  assert.equal(cat.vx, 0);
  assert.equal(cat.vy, 0);
});

for (const [action, input] of Object.entries({
  Jump: { jump: true, jumpPressed: true },
  Up: { up: true },
  Right: towardRoof,
})) {
  test(`${action} climbs the ledge and plants the cat on top`, () => {
    const cat = catchRoof();
    const surfaces = [ground, highRoof];
    advanceUntil((p) => p.motion === "climb", cat, input, surfaces);
    assert.deepEqual(cat.climbStart, { x: cat.x, y: cat.y });
    const startY = cat.y;
    let frames = 0;
    let result;
    while (cat.motion === "climb" && frames < 120) {
      result = stepPlayer(cat, {}, dt, surfaces, noSwitches);
      frames++;
      if (frames === 35) {
        assert.ok(cat.y < startY - 5);
        assert.ok(cat.climbT > 0 && cat.climbT < 1);
        assert.equal(cat.grounded, false);
      }
    }
    assert.ok(frames >= 72 && frames <= 84);
    assert.equal(result.climbed, true);
    assert.equal(cat.motion, "ground");
    assert.equal(cat.ledge, null);
    assert.equal(cat.grounded, true);
    assert.equal(cat.platform, highRoof.id);
    assert.equal(cat.y, highRoof.y);
    assert.ok(cat.x >= highRoof.x + 17);
    stepPlayer(cat, {}, dt, surfaces, noSwitches);
    assert.equal(cat.platform, highRoof.id);
  });
}

const nearbyRoof = { ...highRoof, x: 300, y: 120 };

function approachRoof(y = nearbyRoof.y + 7) {
  return Object.assign(createPlayer(nearbyRoof.x - 27, y), {
    grounded: false,
    motion: "air",
    vx: 200,
    vy: 80,
    coyote: 0,
  });
}

test("Down or moving away drops the cat and prevents an immediate regrab", () => {
  for (const input of [{ right: true, down: true }, { left: true }]) {
    const cat = approachRoof();
    const step = (control) =>
      stepPlayer(cat, control, dt, [nearbyRoof], noSwitches);
    assert.equal(step(towardRoof).grabbed, true);
    assert.equal(step(input).dropped, true);
    assert.equal(cat.motion, "air");
    assert.equal(cat.ledge, null);
    assert.ok(cat.vx < 0);
    for (let frame = 0; frame < 30; frame++) {
      assert.equal(step(towardRoof).grabbed, false);
    }
    assert.ok(cat.x + 28 > nearbyRoof.x && cat.y < nearbyRoof.y + 64);
    assert.ok(cat.ledgeCooldown > 0);
    advanceUntil((p) => p.ledgeCooldown === 0, cat, {}, [nearbyRoof]);
  }
});

test("inactive ledges and an approach from underneath cannot catch the cat", () => {
  const bridge = { ...nearbyRoof, type: "bridge", requires: "bell" };
  const inactive = approachRoof();
  const fallingBelow = approachRoof(nearbyRoof.y + 80);
  const rising = approachRoof();
  rising.vy = -65;
  for (let frame = 0; frame < 50; frame++) {
    assert.equal(
      stepPlayer(inactive, towardRoof, dt, [bridge], noSwitches).grabbed,
      false,
    );
    assert.equal(
      stepPlayer(fallingBelow, towardRoof, dt, [nearbyRoof], noSwitches)
        .grabbed,
      false,
    );
  }
  assert.equal(
    stepPlayer(rising, towardRoof, dt, [nearbyRoof], noSwitches).grabbed,
    false,
  );
  const active = approachRoof();
  assert.equal(
    stepPlayer(active, towardRoof, dt, [bridge], new Set(["bell"])).grabbed,
    true,
  );
  assert.equal(stepPlayer(active, {}, dt, [bridge], noSwitches).dropped, true);
});

test("a leftward catch and climb use the right edge of a platform", () => {
  const edge = nearbyRoof.x + nearbyRoof.w;
  const cat = approachRoof();
  cat.x = edge + 27;
  cat.vx = -cat.vx;
  cat.dir = -1;
  const left = { left: true };
  const step = (input) => stepPlayer(cat, input, dt, [nearbyRoof], noSwitches);
  assert.equal(step(left).grabbed, true);
  assert.deepEqual(cat.ledge, {
    x: edge,
    y: nearbyRoof.y,
    dir: -1,
    platformId: nearbyRoof.id,
  });
  for (let frame = 0; frame < 110 && !cat.grounded; frame++) step(left);
  assert.equal(cat.platform, nearbyRoof.id);
  assert.ok(cat.x <= edge - 17);
});

const bridges = platforms.filter((platform) => platform.requires);
for (const bridge of bridges) {
  test(`the ${bridge.requires} bridge supports the cat only after its switch activates`, () => {
    const drop = () => createPlayer(bridge.x + bridge.w / 2, bridge.y - 90);
    const closed = drop();
    const otherSwitches = new Set(
      bridges
        .map((platform) => platform.requires)
        .filter((id) => id !== bridge.requires),
    );
    advanceUntil(
      (player) => player.y > bridge.y + 10,
      closed,
      {},
      platforms,
      otherSwitches,
    );
    assert.equal(closed.grounded, false);

    const opened = drop();
    advanceUntil(
      (player) => player.platform === bridge.id,
      opened,
      {},
      platforms,
      new Set([...otherSwitches, bridge.requires]),
    );
    assert.equal(opened.y, bridge.y);
    assert.equal(opened.grounded, true);
  });
}

const route = platforms
  .filter((platform) => !platform.optional)
  .sort((a, b) => a.x - b.x);
test("a raised solid roof blocks the cat from walking into its side", () => {
  const roof = { id: 101, x: 240, w: 200, y: 80, type: "roof" };
  const cat = createPlayer(170, 120);
  for (let i = 0; i < 100; i++)
    stepPlayer(
      cat,
      { right: true },
      dt,
      [{ ...ground, w: 400 }, roof],
      new Set(),
    );
  assert.ok(cat.x <= 224.1);
  assert.equal(cat.y, 120);
});
for (const bridge of bridges) {
  const index = route.indexOf(bridge);
  for (const dir of [1, -1]) {
    const from = route[index - dir];
    const to = route[index + dir];
    const edge = dir === 1 ? from.x + from.w : from.x;
    const move = { right: dir === 1, left: dir === -1, run: true };

    test(`the closed ${bridge.requires} bridge blocks sprint jumps from ${from.id} to ${to.id}`, () => {
      for (const offset of [-8, 8, 24, 40]) {
        const cat = createPlayer(edge - dir * 130, from.y);
        advanceUntil((p) => (p.x - edge) * dir >= offset, cat, move, platforms);
        const jump = stepPlayer(
          cat,
          { ...move, jumpPressed: true, jump: true },
          dt,
          platforms,
          noSwitches,
        );
        assert.equal(jump.jumped, true);
        for (let frame = 0; frame < 180; frame++) {
          stepPlayer(cat, { ...move, jump: true }, dt, platforms, noSwitches);
          assert.notEqual(cat.platform, to.id);
          assert.notEqual(cat.ledge?.platformId, to.id);
        }
      }
    });

    test(`the active ${bridge.requires} bridge connects ${from.id} to ${to.id}`, () => {
      const active = new Set([bridge.requires]);
      const cat = createPlayer(edge - dir * 90, from.y);
      advanceUntil(
        (p) => p.platform === bridge.id,
        cat,
        move,
        platforms,
        active,
      );
      if (to.y < bridge.y) {
        const secondEdge = dir === 1 ? bridge.x + bridge.w : bridge.x;
        advanceUntil(
          (p) => (p.x - secondEdge) * dir >= -55,
          cat,
          move,
          platforms,
          active,
        );
        const jump = stepPlayer(
          cat,
          { ...move, jump: true, jumpPressed: true },
          dt,
          platforms,
          active,
        );
        assert.equal(jump.jumped, true);
      }
      advanceUntil(
        (p) => p.platform === to.id,
        cat,
        { ...move, jump: true },
        platforms,
        active,
      );
      assert.equal(cat.y, to.y);
    });
  }
}
for (const [index, from] of route.entries()) {
  const to = route[index + 1];
  const edge = from.x + from.w;
  if (!to || from.requires || to.requires || edge >= to.x) continue;

  test(`main route gap ${from.id} to ${to.id} is reachable`, () => {
    function crosses(run) {
      const cat = createPlayer(edge - Math.min(140, from.w / 2), from.y);
      const move = { right: true, run };
      advanceUntil((player) => player.x >= edge - 12, cat, move, platforms);
      const takeoff = stepPlayer(
        cat,
        { ...move, jumpPressed: true, jump: true },
        dt,
        platforms,
        noSwitches,
      );
      if (!takeoff.jumped) return false;
      for (let frame = 0; frame < 240 && !cat.grounded; frame++) {
        stepPlayer(cat, { ...move, jump: true }, dt, platforms, noSwitches);
      }
      return cat.grounded && cat.platform === to.id && cat.y === to.y;
    }

    assert.ok(
      crosses(false) || crosses(true),
      `Unable to cross the ${to.x - edge}px gap to platform ${to.id}`,
    );
  });
}

for (let i = 1; i < route.length; i++) {
  const from = route[i],
    to = route[i - 1];
  if (from.requires || to.requires || to.x + to.w >= from.x) continue;
  test(`return gap ${from.id} to ${to.id} is reachable`, () => {
    function crosses(run) {
      const cat = createPlayer(from.x + 120, from.y);
      advanceUntil(
        (p) => p.x <= from.x + 12,
        cat,
        { left: true, run },
        platforms,
      );
      stepPlayer(
        cat,
        { left: true, run, jump: true, jumpPressed: true },
        dt,
        platforms,
        new Set(),
      );
      for (let f = 0; f < 240 && !cat.grounded; f++)
        stepPlayer(
          cat,
          { left: true, run, jump: true },
          dt,
          platforms,
          new Set(),
        );
      return cat.platform === to.id;
    }
    assert.ok(crosses(false) || crosses(true));
  });
}
