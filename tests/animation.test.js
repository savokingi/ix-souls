import test from "node:test";
import assert from "node:assert/strict";
import { createPlayer, stepPlayer } from "../src/physics.js";
import { updateCatRig } from "../src/cat.js";
import {
  homePose,
  wakePose,
  WAKE_DURATION,
  HOME_DURATION,
} from "../src/cinematics.js";

test("planted paws stay fixed in world coordinates during a steady walk", () => {
  const p = createPlayer(100, 552);
  p.vx = 100;
  let contacts = 0;
  for (let i = 0; i < 180; i++) {
    const previous = p.rig?.feet.map((f) => ({ ...f }));
    p.x += p.vx / 120;
    updateCatRig(p, 1 / 120);
    p.rig.feet.forEach((f, j) => {
      if (previous?.[j].stance && f.stance) {
        assert.ok(Math.abs(p.x + f.x - f.anchor) < 0.001);
        contacts++;
      }
      assert.ok(Number.isFinite(f.x) && Number.isFinite(f.y));
    });
  }
  assert.ok(contacts > 100);
});
test("precision walking stays slow even if sprint is also held", () => {
  const p = createPlayer(100, 552);
  for (let i = 0; i < 180; i++)
    stepPlayer(
      p,
      { right: true, run: true, slow: true },
      1 / 120,
      [{ id: 1, x: 0, w: 1000, y: 552 }],
      new Set(),
    );
  assert.ok(p.vx > 99 && p.vx <= 100);
  assert.equal(p.grounded, true);
});
test("waking starts asleep and ends fully awake with settled camera", () => {
  assert.equal(wakePose(0).sleep, 1);
  assert.equal(wakePose(0).walk, 0);
  const end = wakePose(WAKE_DURATION);
  assert.equal(end.sleep, 0);
  assert.equal(end.stretch, Math.sin(Math.PI) * 0.85);
  assert.equal(end.walk, 80);
  assert.equal(end.zoom, 1);
});
test("the cat must approach, jump onto the sill and disappear before ending", () => {
  const home = { x: 11570, y: 530 };
  const at = (t) => homePose(t, 11520, home);
  assert.equal(at(0).y, 530);
  assert.equal(at(1.7).motion, "air");
  assert.ok(at(1.7).y < 490);
  assert.equal(at(2.2).y, 501);
  assert.equal(at(3).done, false);
  assert.equal(at(3.9).opacity, 0);
  assert.equal(at(HOME_DURATION).done, true);
  let prev = at(0);
  for (let t = 1 / 120; t < HOME_DURATION; t += 1 / 120) {
    const next = at(t);
    assert.ok(
      Math.hypot(next.x - prev.x, next.y - prev.y) < 5,
      "No discontinuity in the path",
    );
    prev = next;
  }
});
test("home entry mirrors its path when approaching from the right", () => {
  const home = { x: 1000, y: 530 };
  for (let t = 0; t <= HOME_DURATION; t += 1 / 120) {
    const left = homePose(t, 950, home),
      right = homePose(t, 1050, home);
    assert.ok(Math.abs((left.x + right.x) / 2 - home.x) < 0.001);
    assert.equal(left.y, right.y);
    assert.equal(right.entryDirection, -1);
  }
});
