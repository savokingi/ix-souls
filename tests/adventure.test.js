import assert from "node:assert/strict";
import test from "node:test";
import { Adventure } from "../src/adventure.js";
import { createStage, STAGES } from "../src/campaign.js";
import { createPlayer, stepPlayer } from "../src/physics.js";

const dt = 1 / 120;
const ground = (x, w, y = 520, id = 1, requires) => ({ id, x, w, y, requires, type: "wood" });
const stage = (entities, platforms = [ground(0, 900)], requires = []) => ({
  id: 1, end: 900, goal: "Путь домой", region: "city",
  spawn: { x: 55, y: 520 }, checkpoints: [{ x: 55, y: 520 }, { x: 780, y: 520 }],
  exit: { x: 850, y: 520, requires }, entities, platforms,
});
const simulation = (level, x, y = 520, saved) => {
  const player = createPlayer(x, y);
  const adventure = new Adventure(level, saved);
  const advance = (seconds, input = {}, physical = true) => {
    const events = [];
    for (let frame = 0; frame < Math.ceil(seconds / dt); frame++) {
      const buttons = frame ? { ...input, action: false, jumpPressed: false } : input;
      const event = adventure.update(player, buttons, dt);
      events.push(event);
      if (event.reset || event.completed) break;
      if (physical) stepPlayer(player, buttons, dt, level.platforms, adventure.switches);
    }
    return events;
  };
  return { player, adventure, advance };
};

test("the pressure plate responds to paws and stays down under a pushed crate", () => {
  const entities = [
    { type: "crate", id: "cargo", x: 183, y: 520, w: 42 },
    { type: "plate", id: "plate", x: 348, y: 520, w: 64, controls: "span" },
  ];
  const { player, adventure, advance } = simulation(stage(entities), 348);
  advance(dt);
  assert.ok(adventure.switches.has("span"));
  player.x = 135;
  advance(dt);
  assert.ok(!adventure.switches.has("span"));
  advance(2, { right: true, interact: true, action: true });
  assert.equal(adventure.entities[0].x, 348);
  assert.ok(adventure.switches.has("span"));
  adventure.reset();
  assert.equal(adventure.entities[0].x, 348);
  const restored = new Adventure(stage(entities), adventure.serialize());
  assert.ok(restored.switches.has("span"));
  assert.equal(restored.entities[0].x, 348);
  assert.equal(entities[0].x, 183);
});

test("the player can pull away from a crate, and an unfinished crate resets", () => {
  const level = stage([{ id: "pot", type: "crate", x: 260, y: 520, w: 44, variant: "pot" }]);
  const { player, adventure, advance } = simulation(level, 213);
  advance(1, { left: true, interact: true, action: true });
  assert.ok(adventure.entities[0].x < 168);
  assert.ok(player.x < adventure.entities[0].x);
  adventure.reset();
  assert.equal(adventure.entities[0].x, 260);
});

test("the line requires a sustained pull and unlocks its bridge permanently", () => {
  const entities = [{ id: "line", type: "rope", x: 310, y: 520, controls: "span" }];
  const { adventure, advance } = simulation(stage(entities), 274);
  advance(0.3, { left: true, interact: true, action: true });
  assert.ok(adventure.entities[0].progress > 0.3);
  assert.ok(!adventure.switches.has("span"));
  assert.equal(adventure.tug, 1);
  advance(0.7);
  assert.equal(adventure.entities[0].progress, 0);
  const retry = simulation(stage(entities), 274);
  retry.advance(0.8, { left: true, interact: true, action: true });
  assert.ok(retry.adventure.switches.has("span"));
  assert.deepEqual(retry.adventure.serialize().switches, ["span"]);
});

for (const type of ["basket", "boat"]) {
  test(`a ${type} transports a standing player over a gap through physics`, () => {
    const level = stage([{ type, id: "ride", x: 160, y: 500, w: 95, range: 520, period: 7 }],
      [ground(0, 102, 498), ground(730, 170, 515, 2)]);
    const { player, adventure, advance } = simulation(level, 157, 500);
    advance(3.5);
    assert.ok(player.grounded);
    assert.equal(player.platform, adventure.entities[0].surface.id);
    assert.ok(player.x > 670);
    assert.ok(Math.abs(player.y - adventure.entities[0].surface.y) < 0.1);
    assert.equal(adventure.carrierFor(player), adventure.entities[0]);
  });
}

test("a mouse requires a nearby grounded swipe and stays in its burrow after a reload", () => {
  const entities = [{ id: "mouse", type: "mouse", x: 290, y: 520, burrowX: 342, controls: "passage" }];
  const { player, adventure, advance } = simulation(stage(entities, undefined, ["passage"]), 245);
  player.grounded = false;
  assert.ok(advance(dt, { action: true }, false)[0].meowed);
  assert.ok(!adventure.isOpen("passage"));
  player.grounded = true;
  const [event] = advance(dt, { action: true });
  assert.equal(event.scratch.dir, 1);
  assert.ok(adventure.isOpen("passage"));
  advance(0.7);
  assert.equal(adventure.entities[0].x, 342);
  const restored = new Adventure(stage(entities, undefined, ["passage"]), adventure.serialize());
  assert.equal(restored.entities[0].progress, 1);
  assert.equal(restored.entities[0].x, 342);
});

test("the rain clears only after staying under cover and remains clear after reloading", () => {
  const entities = [{ id: "roots", type: "cover", variant: "rain-shelter", x: 240, y: 520, w: 105, controls: "dry" }];
  const { player, adventure, advance } = simulation(stage(entities, undefined, ["dry"]), 225);
  advance(3);
  assert.equal(adventure.rainStrength, 1);
  player.x = 280;
  advance(1.7);
  assert.ok(!adventure.isOpen("dry"));
  player.x = 225;
  advance(dt);
  player.x = 280;
  advance(0.8);
  assert.ok(!adventure.isOpen("dry"));
  advance(2.7);
  assert.ok(adventure.isOpen("dry"));
  assert.equal(adventure.rainStrength, 0);
  const restored = new Adventure(stage(entities, undefined, ["dry"]), adventure.serialize());
  assert.ok(restored.isOpen("dry"));
  assert.equal(restored.rainStrength, 0);
});

test("crows warn before a reset, and crouching, meowing and bells change detection", () => {
  const entities = [
    { id: "bird", type: "crow", x: 300, y: 520, range: 0 },
    { id: "bush", type: "cover", x: 250, y: 520, w: 100 },
    { id: "ring", type: "bell", x: 100, y: 520, controls: "rang" },
  ];
  const { player, adventure, advance } = simulation(stage(entities), 300);
  assert.ok(advance(0.5).some(({ notice, reset }) => notice && !reset));
  assert.ok(advance(1).some(({ reset }) => reset));
  adventure.reset();
  assert.ok(!advance(2, { down: true }).some(({ reset }) => reset));
  assert.ok(advance(2, { action: true }).some(({ meowed }) => meowed));
  assert.equal(adventure.entities[0].alert, 0);
  player.x = 100;
  assert.ok(advance(dt, { action: true }).some(({ interacted }) => interacted));
  assert.ok(adventure.switches.has("rang"));
  assert.equal(adventure.stats.distractions, 2);
});

test("the kitten walks to a closed crossing, waits, then follows when it opens", () => {
  const level = stage([
    { id: "little-cat", type: "kitten", x: 170, y: 520 },
    { id: "rope", type: "rope", x: 215, y: 520, controls: "span" },
    { id: "cat-door", type: "gate", x: 773, y: 520, requires: "little-cat" },
  ], [ground(0, 320), ground(320, 235, 520, 2, "span"), ground(555, 345, 520, 3)],
  ["span", "little-cat"]);
  const { player, adventure, advance } = simulation(level, 170);
  assert.ok(advance(dt, { action: true }).some(({ meowed }) => meowed));
  const kitten = adventure.entities[0];
  player.x = 752;
  advance(2, {}, false);
  assert.ok(kitten.waiting);
  assert.ok(kitten.x >= 318 && kitten.x <= 320);
  assert.ok(!adventure.switches.has("little-cat"));
  player.x = 180;
  advance(0.8, { interact: true, left: true, action: true });
  assert.ok(adventure.switches.has("span"));
  player.x = 752;
  advance(0.3, {}, false);
  const restored = new Adventure(stage(level.entities, level.platforms, level.exit.requires), adventure.serialize());
  assert.equal(restored.entities[0].x, kitten.x);
  assert.ok(kitten.x < 400);
  advance(4, {}, false);
  assert.ok(adventure.switches.has("little-cat"));
  player.x = 850;
  assert.ok(advance(dt, {}, false).some(({ completed }) => completed));
});

test("the lantern awakens a guardian and opens the previously closed exit", () => {
  const level = stage([
    { id: "wick", type: "lantern", x: 450, y: 520, controls: "light" },
    { id: "keeper", type: "guardian", x: 510, y: 520, requires: "light", controls: "moon" },
  ], undefined, ["moon"]);
  const { player, adventure, advance } = simulation(level, 850);
  assert.ok(!advance(dt).some(({ completed }) => completed));
  player.x = 456;
  advance(dt, { action: true });
  assert.ok(adventure.entities[1].active);
  assert.ok(adventure.switches.has("moon"));
  player.x = 850;
  assert.ok(advance(dt).some(({ completed }) => completed));
});

test("wind slows travel, and cautious movement steadies a narrow beam", () => {
  const level = stage([
    { id: "air", type: "wind", x: 200, y: 520, w: 470, period: 3, duration: 1.8 },
    { id: "narrow", type: "beam", x: 200, y: 520, w: 470, period: 3, duration: 1.8 },
  ]);
  const { player, adventure, advance } = simulation(level, 250);
  adventure.time = 1;
  player.vx = 180;
  assert.ok(advance(0.4, {}, false).some(({ notice }) => notice));
  assert.ok(player.vx < 0);
  advance(0.4, { right: true, slow: true });
  assert.equal(adventure.entities[1].progress, 0);
  adventure.time = 1;
  assert.ok(advance(1.3, {}, false).some(({ reset }) => reset));
});

test("train and tide telegraph danger before recovering or resetting the player", () => {
  const train = simulation(stage([
    { id: "train", type: "train", x: 200, y: 520, w: 270, period: 8 },
    { id: "niche", type: "cover", x: 295, y: 520, w: 64 },
  ]), 320);
  train.adventure.time = 2.45;
  assert.ok(!train.advance(0.2, {}, false).some(({ reset }) => reset));
  assert.ok(train.adventure.entities[0].warning);
  train.adventure.time = 4.25;
  assert.ok(!train.advance(0.5, { down: true }, false).some(({ notice, reset }) => notice || reset));
  train.adventure.time = 4.25;
  train.player.y = 442;
  assert.ok(!train.advance(0.5, {}, false).some(({ notice, reset }) => notice || reset));
  train.adventure.time = 4.25;
  train.player.y = 520;
  assert.ok(train.advance(0.15, {}, false).some(({ notice, reset }) => notice && !reset));
  assert.ok(train.advance(0.5, {}, false).some(({ reset }) => reset));
  const flood = simulation(stage([
    { id: "water", type: "flood", x: 200, y: 465, w: 289, period: 7 },
  ]), 320);
  flood.adventure.time = 3.2;
  assert.ok(flood.advance(0.12, {}, false).some(({ notice, reset }) => notice && !reset));
  flood.player.y = 440;
  assert.ok(!flood.advance(0.7, {}, false).some(({ reset }) => reset));
  flood.player.y = 520;
  assert.ok(flood.advance(0.8, {}, false).some(({ reset }) => reset));
});

test("a fragile board shakes, loses physical collision and recovers after a fall or wait", () => {
  const level = stage([{ id: "glass", type: "fragile", x: 161, y: 520, platformId: 2, duration: 0.7 }],
    [ground(0, 160), ground(160, 320, 520, 2), ground(480, 420, 520, 3)]);
  const { player, adventure, advance } = simulation(level, 285);
  assert.ok(advance(0.3).some(({ notice }) => notice));
  assert.ok(player.grounded);
  advance(0.55);
  assert.ok(!player.grounded);
  assert.ok(!adventure.switches.has("fragile:glass"));
  assert.ok(!adventure.serialize().switches.includes("fragile:glass"));
  advance(3.4, {}, false);
  assert.ok(adventure.switches.has("fragile:glass"));
  Object.assign(player, createPlayer(285, 520));
  advance(0.85);
  adventure.reset();
  assert.ok(adventure.switches.has("fragile:glass"));
});

test("only stage-local save fields and an on-platform kitten position are restored", () => {
  const level = stage([{ id: "cat", type: "kitten", x: 100, y: 520 }]);
  const adventure = new Adventure(level, {
    stage: level.id, checkpoint: 999, switches: ["foreign", {}],
    kittens: [{ id: "cat", x: 520, y: 999 }], stats: { meows: -1, resets: 5 },
  });
  assert.equal(adventure.checkpoint, level.checkpoints[0]);
  assert.deepEqual(adventure.serialize().switches, []);
  assert.equal(adventure.stats.meows, 0);
  assert.equal(adventure.stats.resets, 5);
  assert.ok(!adventure.entities[0].active);
});

test("each authored kitten can follow the terrain to its stage goal", () => {
  for (const { index } of STAGES) {
    const level = createStage(index);
    const entity = level.entities.find(({ type }) => type === "kitten");
    if (!entity) continue;
    const { player, adventure, advance } = simulation(level, entity.x, entity.y);
    advance(dt, { action: true }, false);
    for (const surface of level.platforms)
      if (surface.requires) adventure.switches.add(surface.requires);
    player.x = level.exit.x;
    player.y = level.exit.y;
    advance(30, {}, false);
    const kitten = adventure.entities.find(({ id }) => id === entity.id);
    assert.ok(kitten.delivered, `Stage ${index + 1}: kitten waited at ${kitten.x}, ${kitten.y}`);
  }
});
