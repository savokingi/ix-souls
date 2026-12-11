import assert from "node:assert/strict";
import test from "node:test";
import { sampleCatPose, updateCatMotion } from "../src/cat-motion.js";
import { createPlayer, stepPlayer } from "../src/physics.js";

const dt = 1 / 120;
const floor = { id: 1, x: 0, w: 6000, y: 120, type: "roof" };
const platforms = [floor];
const switches = new Set();
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function advance(cat, input) {
  const events = stepPlayer(cat, input, dt, platforms, switches);
  const rig = updateCatMotion(cat, dt, { input, events, platforms, switches });
  return { events, pose: sampleCatPose(cat, rig.elapsed), x: cat.x, y: cat.y };
}

function worldPoint(frame, point) {
  return { x: frame.x + point.x * frame.pose.facing, y: frame.y + point.y };
}

test("the knees of planted limbs move continuously through a reversal", () => {
  for (const [initial, reversed] of [["right", "left"], ["left", "right"]]) {
    const cat = createPlayer(3000, floor.y);
    let before;
    for (let frame = 0; frame < 200; frame++) {
      before = advance(cat, { [initial]: true });
    }

    let checked = 0;
    for (let frame = 0; frame < 60; frame++) {
      const after = advance(cat, { [reversed]: true });
      if (before.pose.facing !== after.pose.facing) {
        after.pose.feet.forEach((limb, index) => {
          const previous = before.pose.feet[index];
          if (!previous.stance || !limb.stance) return;
          const motion = distance(
            worldPoint(before, previous.knee),
            worldPoint(after, limb.knee),
          );
          assert.ok(
            motion < 5,
            `${initial}-to-${reversed}, limb ${index}: knee moved ${motion.toFixed(2)} px`,
          );
          checked++;
        });
      }
      before = after;
    }
    assert.ok(checked > 0, `expected a planted paw during the ${initial}-to-${reversed} turn`);
  }
});

test("forepaws keep their horizontal trajectory on touchdown", () => {
  const cat = createPlayer(500, floor.y);
  let before;
  for (let frame = 0; frame < 160; frame++) {
    const after = advance(cat, {
      right: true,
      jump: true,
      jumpPressed: frame === 0,
    });
    if (after.events.landed) {
      let checked = 0;
      after.pose.feet.forEach((limb, index) => {
        if (!limb.front) return;
        const previous = before.pose.feet[index];
        assert.ok(!previous.stance && limb.stance);
        const motion = Math.abs(
          worldPoint(after, limb.foot).x - worldPoint(before, previous.foot).x,
        );
        assert.ok(
          motion < 4,
          `forepaw ${index} moved ${motion.toFixed(2)} px on touchdown`,
        );
        checked++;
      });
      assert.equal(checked, 2);
      return;
    }
    before = after;
  }
  assert.fail("the jump did not land");
});

test("proximal limb segments retain their lengths through steady gaits", () => {
  let baseline;
  for (const [gait, speed] of [
    ["walk", 100],
    ["walk", 180],
    ["trot", 245],
    ["gallop", 318],
  ]) {
    const cat = createPlayer(500, floor.y);
    cat.vx = speed;
    for (let frame = 0; frame < 360; frame++) {
      cat.x += speed * dt;
      const rig = updateCatMotion(cat, dt);
      if (frame < 120) continue;

      assert.equal(rig.gait, gait);
      const lengths = sampleCatPose(cat, rig.elapsed).feet.map(
        ({ root, knee }) => distance(root, knee),
      );
      baseline ??= lengths;
      lengths.forEach((length, index) => {
        const change = Math.abs(length - baseline[index]);
        assert.ok(
          change < 0.1,
          `${gait} at ${speed} px/s, limb ${index}: length changed ${change.toFixed(2)} px`,
        );
      });
    }
  }
});

test("forepaws approach their seated positions as the torso settles", () => {
  const cat = createPlayer(500, floor.y);
  updateCatMotion(cat, dt);
  cat.sit = 1;
  let nearlySeated;
  let pose;
  for (let frame = 0; frame < 180; frame++) {
    const rig = updateCatMotion(cat, dt);
    pose = sampleCatPose(cat, rig.elapsed);
    if (pose.sitBlend >= 0.98) nearlySeated ??= pose;
  }
  assert.ok(nearlySeated);
  pose.feet.forEach((limb, index) => {
    if (!limb.front) return;
    assert.ok(limb.stance);
    const remaining = Math.abs(nearlySeated.feet[index].foot.x - limb.foot.x);
    assert.ok(
      remaining < 6,
      `forepaw ${index} still had ${remaining.toFixed(2)} px to travel`,
    );
  });
});
