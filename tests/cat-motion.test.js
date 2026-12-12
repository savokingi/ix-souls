import assert from "node:assert/strict";
import test from "node:test";
import { createPlayer, stepPlayer } from "../src/physics.js";
import { sampleCatPose, updateCatMotion } from "../src/cat-motion.js";

const dt = 1 / 120;
const floor = { id: 1, x: 0, w: 6000, y: 120, type: "roof" };
const switches = new Set();

function gaitTrace(speed, crouch = 0) {
  const cat = createPlayer(500, floor.y);
  cat.vx = speed;
  cat.crouch = crouch;
  const contacts = [];
  let stanceFrames = 0;
  let suspended = 0;
  let minSpine = 0;
  let maxSpine = 0;
  let supportChecks = 0;
  for (let frame = 0; frame < 600; frame++) {
    const before = cat.rig?.feet.map((paw) => ({ ...paw }));
    cat.x += speed * dt;
    const rig = updateCatMotion(cat, dt);
    const pose = sampleCatPose(cat, frame * dt);
    if (frame < 220) continue;
    supportChecks += verifySupports(cat, pose, before);
    stanceFrames += rig.feet.filter((paw) => paw.stance).length;
    if (rig.feet.every((paw) => !paw.stance)) suspended++;
    minSpine = Math.min(minSpine, pose.spine.extension);
    maxSpine = Math.max(maxSpine, pose.spine.extension);
    if (rig.touchdowns.length) {
      contacts.push({
        frame,
        indices: rig.touchdowns.map((contact) => contact.index),
        registerErrors: rig.touchdowns
          .filter((contact) => !contact.front)
          .map((contact) =>
            Math.abs(contact.x - rig.feet[contact.index + 1].registeredX),
          ),
      });
    }
  }
  return {
    contacts,
    suspended,
    supportChecks,
    duty: stanceFrames / ((600 - 220) * 4),
    minSpine,
    maxSpine,
    gait: cat.rig.gait,
  };
}

function advance(cat, input, platforms = [floor]) {
  const before = cat.rig?.feet.map((paw) => ({ ...paw }));
  const events = stepPlayer(cat, input, dt, platforms, switches);
  const rig = updateCatMotion(cat, dt, { input, events, platforms, switches });
  const pose = sampleCatPose(cat, rig.elapsed);
  verifySupports(cat, pose, before);
  return { events, rig, pose };
}

function verifySupports(cat, pose, before) {
  let checks = 0;
  for (const [i, foot] of pose.feet.entries()) {
    if (!foot.stance) continue;
    assert.ok(Math.abs(cat.x + foot.foot.x * pose.facing - foot.anchor) < 1e-8);
    assert.ok(Math.abs(cat.y + foot.foot.y - foot.anchorY) < 1e-8);
    if (!before?.[i].stance) continue;
    assert.equal(foot.anchor, before[i].anchor);
    assert.equal(foot.anchorY, before[i].anchorY);
    checks++;
  }
  return checks;
}

test("a walk has four lateral beats and hind paws register into earlier forepaw prints", () => {
  const { gait, contacts, suspended, supportChecks } = gaitTrace(100);
  assert.equal(gait, "walk");
  assert.ok(contacts.length > 12);
  assert.ok(supportChecks > 700);
  assert.equal(suspended, 0);
  const order = [2, 3, 0, 1];
  const start = order.indexOf(contacts[0].indices[0]);
  contacts.forEach(({ indices, registerErrors }, i) => {
    assert.deepEqual(indices, [order[(start + i) % order.length]]);
    assert.ok(registerErrors.every((error) => error < 2));
  });
  const brisk = gaitTrace(180);
  assert.equal(brisk.gait, "walk");
  assert.ok(brisk.contacts.length > contacts.length);
});

test("trot alternates diagonal pairs and gallop uses unequal beats with suspension", () => {
  const trot = gaitTrace(245);
  assert.equal(trot.gait, "trot");
  assert.ok(trot.contacts.length > 12);
  assert.ok(trot.supportChecks > 500);
  const diagonal = [
    [0, 3],
    [1, 2],
  ];
  const start = trot.contacts[0].indices[0] === 0 ? 0 : 1;
  trot.contacts.forEach(({ indices }, i) => {
    assert.deepEqual(indices, diagonal[(i + start) % 2]);
  });

  const gallop = gaitTrace(318);
  assert.equal(gallop.gait, "gallop");
  assert.ok(gallop.suspended > 12);
  assert.ok(gallop.maxSpine - gallop.minSpine > 1);
  const beats = gallop.contacts
    .slice(1)
    .map(({ frame }, i) => frame - gallop.contacts[i].frame);
  assert.ok(Math.max(...beats) > Math.min(...beats) * 2);
});

test("walking cadence changes with speed and crouching keeps a longer, more even support pattern", () => {
  const relaxed = gaitTrace(100);
  const brisk = gaitTrace(180);
  const creeping = gaitTrace(100, 1);
  const sameSidePhase = ({ contacts }) => {
    const fractions = contacts.slice(0, -4).flatMap(({ frame, indices }, i) => {
      if (indices[0] !== 0 && indices[0] !== 2) return [];
      return [(contacts[i + 1].frame - frame) / (contacts[i + 4].frame - frame)];
    });
    return fractions.reduce((sum, fraction) => sum + fraction, 0) / fractions.length;
  };
  assert.ok(sameSidePhase(brisk) < sameSidePhase(relaxed));
  assert.ok(sameSidePhase(relaxed) < sameSidePhase(creeping) - 0.015);
  assert.ok(Math.abs(sameSidePhase(creeping) - 0.25) < 0.025);
  assert.ok(brisk.duty < relaxed.duty && relaxed.duty < creeping.duty);
});

test("lift-off and set-down are slow in world coordinates with low toe clearance", () => {
  const cat = createPlayer(500, floor.y);
  cat.vx = 100;
  let path = null;
  let done = false;
  for (let frame = 0; frame < 320 && !done; frame++) {
    cat.x += cat.vx * dt;
    const rig = updateCatMotion(cat, dt);
    if (frame < 170) continue;
    const paw = rig.feet[3];
    if (paw.swing && !path)
      path = [{ x: paw.swing.start.x, y: paw.swing.start.y }];
    if (!path) continue;
    path.push({ x: paw.wx, y: paw.wy });
    if (paw.stance) done = true;
  }
  assert.ok(done && path.length > 10);
  const lengths = path
    .slice(1)
    .map((next, i) => Math.hypot(next.x - path[i].x, next.y - path[i].y));
  const peak = Math.max(...lengths);
  assert.ok(lengths[0] < peak * 0.08 && lengths.at(-1) < peak * 0.08);
  const clearance = floor.y - 1 - Math.min(...path.map((sample) => sample.y));
  assert.ok(clearance > 3 && clearance < 7);
  const apex = path.findIndex((sample) => sample.y <= floor.y - 1 - clearance + 1e-8);
  assert.ok(apex / (path.length - 1) < 0.48);
});

test("a sprint reversal passes through a frontal pose while planted paws keep their world contacts", () => {
  const cat = createPlayer(2400, floor.y);
  const right = { right: true, run: true };
  const left = { left: true, run: true };
  for (let frame = 0; frame < 160; frame++) advance(cat, right);
  let minProfile = 1;
  let profileSamples = 0;
  let maxLeg = 0;
  let previousHead;
  for (let frame = 0; frame < 170; frame++) {
    const { pose, rig } = advance(cat, left);
    assert.equal(Math.abs(pose.facing), 1);
    minProfile = Math.min(minProfile, pose.turnProfile);
    if (rig.gait === "turn") profileSamples++;
    const head = cat.x + pose.head.x * pose.facing;
    if (previousHead !== undefined)
      assert.ok(Math.abs(head - previousHead) < 12);
    previousHead = head;
    for (const leg of pose.feet) {
      maxLeg = Math.max(
        maxLeg,
        Math.hypot(leg.root.x - leg.foot.x, leg.root.y - leg.foot.y),
      );
    }
  }
  assert.ok(minProfile < 0.15 && profileSamples > 16);
  assert.ok(maxLeg < 56);
  assert.equal(cat.rig.facing, -1);

  for (let frame = 0; frame < 130; frame++) advance(cat, {});
  assert.equal(cat.rig.gait, "idle");
  assert.ok(cat.rig.feet.every((paw) => paw.stance));
});

test("a brief direction correction unwinds the pivot without flipping the cat", () => {
  const cat = createPlayer(2400, floor.y);
  for (let frame = 0; frame < 130; frame++) advance(cat, { right: true });

  let startedTurning = false;
  for (let frame = 0; frame < 18; frame++) {
    const { pose, rig } = advance(cat, { left: true });
    startedTurning ||= Boolean(rig.turn);
    assert.equal(pose.facing, 1);
  }
  assert.ok(startedTurning);
  for (let frame = 0; frame < 90; frame++) {
    const { pose } = advance(cat, { right: true });
    assert.equal(pose.facing, 1);
  }
  assert.equal(cat.rig.turn, null);
});

test("the spine extends with the paws during the first gallop after acceleration", () => {
  const cat = createPlayer(500, floor.y);
  const extended = [];
  const gathered = [];
  for (let frame = 0; frame < 325; frame++) {
    const { pose, rig } = advance(cat, { right: true, run: frame > 170 });
    if (frame < 235 || rig.gait !== "gallop") continue;
    const [farHind, farFore, nearHind, nearFore] = pose.feet;
    const span = (farFore.foot.x + nearFore.foot.x - farHind.foot.x - nearHind.foot.x) / 2;
    if (span > 72) extended.push(pose.spine.extension);
    if (span < 32) gathered.push(pose.spine.extension);
  }
  const mean = values => values.reduce((total, value) => total + value, 0) / values.length;
  assert.ok(extended.length > 10 && gathered.length > 10);
  assert.ok(mean(extended) > mean(gathered) + 0.9);
});

test("the frontal pivot retains chest depth and avoids a collapsed torso axis", () => {
  const cat = createPlayer(2400, floor.y);
  for (let frame = 0; frame < 120; frame++) {
    advance(cat, { right: true, slow: true });
  }
  let previousAngle;
  let headOn = false;
  for (let frame = 0; frame < 80; frame++) {
    const { pose } = advance(cat, { left: true, slow: true });
    const dx = pose.shoulder.x - pose.hips.x;
    const dy = pose.shoulder.y - pose.hips.y;
    const angle = Math.atan2(dy, dx);
    if (pose.turnProfile < 0.16) {
      headOn = true;
      assert.ok(dy < -9 && Math.hypot(dx, dy) > 11);
      assert.ok(pose.head.y < pose.shoulder.y);
    }
    if (previousAngle !== undefined)
      assert.ok(Math.abs(angle - previousAngle) < 1);
    previousAngle = angle;
  }
  assert.ok(headOn);
});

test("the jump pushes off with hind support, tucks and lands forepaws first", () => {
  const cat = createPlayer(500, floor.y);
  cat.dir = -1;
  updateCatMotion(cat, dt);
  const ready = advance(cat, { right: true, jump: true, jumpPressed: true });
  assert.equal(ready.events.jumped, true);
  assert.ok(
    ready.pose.feet.filter((paw) => !paw.front).some((paw) => paw.stance),
  );
  assert.ok(
    ready.pose.feet.filter((paw) => paw.front).every((paw) => !paw.stance),
  );

  let tucked = false;
  let highestForeContact = -1;
  let firstHindContact = -1;
  let anticipated = false;
  for (let frame = 1; frame < 140; frame++) {
    const { pose, rig } = advance(cat, { right: true, jump: true });
    if (!cat.grounded && pose.feet.every((paw) => !paw.stance)) {
      if (cat.vy < 0 && pose.feet.some((paw) => paw.foot.y < -22))
        tucked = true;
      if (
        cat.vy > 340 &&
        pose.feet.filter((paw) => paw.front).every((paw) => paw.foot.y > -13)
      )
        anticipated = true;
    }
    for (const paw of rig.touchdowns.filter(
      (contact) => contact.kind === "landing",
    )) {
      if (paw.front) highestForeContact = frame;
      else if (firstHindContact < 0) firstHindContact = frame;
    }
  }
  assert.ok(tucked && anticipated);
  assert.ok(
    highestForeContact > 70 && firstHindContact > highestForeContact + 3,
  );
  assert.equal(cat.rig.facing, 1);
});

test("ledge forepaws grip fixed world points before planting successively on top", () => {
  const roof = { ...floor, x: 300, w: 150 };
  const cat = Object.assign(createPlayer(273, 127), {
    grounded: false,
    motion: "air",
    vx: 200,
    vy: 80,
    coyote: 0,
  });
  const catchResult = advance(cat, { right: true }, [roof]);
  assert.ok(catchResult.events.grabbed);
  for (let frame = 0; frame < 30; frame++) advance(cat, {}, [roof]);
  const hanging = sampleCatPose(cat, cat.rig.elapsed);
  assert.equal(cat.motion, "hang");
  assert.ok(hanging.feet.filter((paw) => paw.front).every((paw) => paw.stance));
  assert.ok(
    hanging.feet.filter((paw) => !paw.front).every((paw) => !paw.stance),
  );
  assert.ok(hanging.shoulder.y < hanging.hips.y - 20);

  const steps = [];
  advance(cat, { jumpPressed: true, jump: true }, [roof]);
  for (let frame = 0; frame < 105 && !cat.grounded; frame++) {
    const { rig } = advance(cat, {}, [roof]);
    steps.push(...rig.touchdowns.filter((contact) => contact.kind === "climb"));
  }
  assert.equal(cat.motion, "ground");
  assert.deepEqual(
    steps.map((paw) => paw.index),
    [1, 3, 0, 2],
  );
  assert.ok(steps.every((paw) => paw.x > roof.x && paw.y === roof.y - 0.9));
});

test("letting go continues from the hanging pose while the torso and tail recover", () => {
  const roof = { ...floor, x: 300, w: 150 };
  const cat = Object.assign(createPlayer(273, 127), {
    grounded: false,
    motion: "air",
    vx: 200,
    vy: 80,
    coyote: 0,
  });
  advance(cat, { right: true }, [roof]);
  for (let frame = 0; frame < 60; frame++) advance(cat, {}, [roof]);
  const before = sampleCatPose(cat, cat.rig.elapsed);
  const { events, pose } = advance(cat, { down: true }, [roof]);
  assert.ok(events.dropped);
  assert.ok(
    Math.hypot(pose.hips.x - before.hips.x, pose.hips.y - before.hips.y) < 2,
  );
  assert.ok(
    Math.hypot(
      pose.tail.tip.x - before.tail.tip.x,
      pose.tail.tip.y - before.tail.tip.y,
    ) < 14,
  );
  assert.ok(pose.feet.every((paw) => !paw.stance));
});

test("rest shapes work for untracked poses and transition through one articulated body", () => {
  const cat = createPlayer(500, floor.y);
  const asleep = sampleCatPose(cat, 0, { sleep: 1 });
  const standing = sampleCatPose(cat, 0);
  assert.equal(verifySupports(cat, asleep), 0);
  assert.ok(asleep.hips.y - standing.hips.y > 15);
  assert.ok(asleep.tail.tip.x > 20);
  cat.sit = 1;
  const seated = sampleCatPose(cat, 0);
  assert.ok(seated.tail.tip.x > seated.hips.x + 20);
  assert.ok(
    Math.abs(seated.tail.tip.y) < 4,
    "resting tail curls beside the paws",
  );
  assert.ok(
    Math.abs(seated.shoulder.x - seated.hips.x) < 12,
    "seated weight stays over the haunches",
  );
  cat.sit = 0;
  for (let frame = 0; frame < 100; frame++)
    updateCatMotion(cat, dt, { sleep: 1 });
  let head = sampleCatPose(cat, 0).head;
  for (let frame = 0; frame < 240; frame++) {
    const t = frame / 240;
    updateCatMotion(cat, dt, {
      sleep: Math.max(0, 1 - t * 3),
      stretch: Math.sin(Math.PI * t),
    });
    const pose = sampleCatPose(cat, frame * dt);
    assert.ok(Math.hypot(pose.head.x - head.x, pose.head.y - head.y) < 2);
    head = pose.head;
  }
});

test("sitting and standing up keep the paws planted and the head continuous", () => {
  const cat = createPlayer(500, floor.y);
  let previous;
  for (let frame = 0; frame < 1000; frame++) {
    const input = frame > 800 ? { right: true } : {};
    const { pose } = advance(cat, input);
    const head = {
      x: cat.x + pose.head.x * pose.facing,
      y: cat.y + pose.head.y,
    };
    if (previous)
      assert.ok(Math.hypot(head.x - previous.x, head.y - previous.y) < 4);
    previous = head;
    if (frame === 780) {
      assert.ok(pose.sitBlend > 0.99);
      assert.ok(Math.abs(pose.shoulder.x - pose.hips.x) < 12);
      assert.ok(pose.feet.every((paw) => paw.stance));
    }
  }
  assert.equal(cat.rig.gait, "walk");
  assert.ok(cat.rig.sitBlend < 0.01);
});
