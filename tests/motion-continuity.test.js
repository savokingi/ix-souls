import assert from "node:assert/strict";
import test from "node:test";
import { sampleCatPose, updateCatMotion } from "../src/cat-motion.js";
import { createPlayer, stepPlayer } from "../src/physics.js";

const dt = 1 / 120;
const floor = { id: 1, x: 0, w: 6000, y: 120, type: "roof" };
const platforms = [floor];
const switches = new Set();
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function advance(cat, input, context = {}) {
  const events = stepPlayer(cat, input, dt, platforms, switches);
  const rig = updateCatMotion(cat, dt, { input, events, platforms, switches, ...context });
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

test("a resting rider sits while its paw contacts follow the moving deck", () => {
  for (const exactOffset of [false, true]) {
    const cat = createPlayer(500, floor.y);
    cat.platform = "carrier";
    const riding = { riding: true, attention: 0 };
    const rig = updateCatMotion(cat, dt, riding);
    for (let frame = 0; frame < 180; frame++) {
      const offset = { x: 2, y: Math.sin(frame / 14) * 0.3 };
      cat.x += offset.x;
      cat.y += offset.y;
      updateCatMotion(cat, dt, {
        ...riding,
        carrierDelta: exactOffset ? offset : undefined,
      });
      assert.equal(rig.gait, "idle");
      if (frame === 90) assert.ok(rig.sitBlend > 0.95);
      if (frame > 132) {
        assert.ok(rig.feet.every((paw) => paw.stance));
        assert.deepEqual(rig.touchdowns, []);
      }
    }

    const planted = rig.feet.map((paw) => ({
      x: paw.wx - cat.x,
      y: paw.wy - cat.y,
    }));
    cat.x -= 2;
    cat.y += 1;
    updateCatMotion(cat, dt, riding);
    rig.feet.forEach((paw, index) => {
      assert.ok(Math.abs(paw.wx - cat.x - planted[index].x) < 1e-8);
      assert.ok(Math.abs(paw.wy - cat.y - planted[index].y) < 1e-8);
    });

    cat.vx = 100;
    for (let frame = 0; frame < 36; frame++) {
      cat.x += 2 + cat.vx * dt;
      updateCatMotion(cat, dt, { ...riding, input: { right: true } });
    }
    assert.equal(rig.gait, "walk");
    assert.ok(rig.sitBlend < 0.1);
  }
});

test("the walk rolls through the shoulders and hips while the cat keeps its gaze steady", () => {
  const cat = createPlayer(500, floor.y);
  const poses = [];
  for (let frame = 0; frame < 360; frame++) {
    const { pose } = advance(cat, { right: true });
    if (frame >= 120) poses.push(pose);
  }
  const range = (joint) => {
    const heights = poses.map((pose) => pose[joint].y);
    return Math.max(...heights) - Math.min(...heights);
  };
  assert.ok(range("shoulder") > 3);
  assert.ok(range("hips") > 2);
  assert.ok(range("head") < range("shoulder") / 2);
});

test("idle gestures keep their support and can be interrupted, with reduced-motion alternatives", () => {
  for (const reducedMotion of [false, true]) {
    const cat = createPlayer(500, floor.y);
    const context = { attention: 0, reducedMotion };
    const gestures = new Set();
    let grooming;
    for (let frame = 0; frame < 14 * 120; frame++) {
      const { pose } = advance(cat, {}, context);
      if (pose.headProfile < 0.6) gestures.add("look");
      if (pose.mouthOpen > 0.8) gestures.add("yawn");
      if (pose.stretch > 0.8 && pose.hips.y < pose.shoulder.y - 10) gestures.add("stretch");
      if (pose.feet.some((paw) => paw.front && !paw.stance && paw.foot.y < -34)) {
        gestures.add("groom");
        assert.equal(pose.feet.filter((paw) => paw.stance).length, 3);
        grooming ??= structuredClone(cat);
      }
    }
    assert.deepEqual([...gestures].sort(), reducedMotion ? [] : ["groom", "look", "stretch", "yawn"]);
    if (grooming) {
      for (let frame = 0; frame < 52; frame++) advance(grooming, { right: true }, context);
      assert.equal(grooming.rig.grooming, null);
      assert.equal(grooming.rig.gait, "walk");
      assert.ok(grooming.x > cat.x + 25);
    }
  }
});
