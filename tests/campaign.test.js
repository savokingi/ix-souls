import assert from "node:assert/strict";
import { test } from "node:test";
import { Adventure } from "../src/adventure.js";
import { createStage, STAGES } from "../src/campaign.js";
import { createPlayer, stepPlayer, WALK_SPEED, RUN_SPEED } from "../src/physics.js";

const FRAME = 1 / 60;

function support(stage, x, y) {
  return stage.platforms.filter((surface) =>
    surface.y === y && x >= surface.x && x <= surface.x + surface.w);
}

function unique(values) {
  return new Set(values).size === values.length;
}

// Probe short runs, full jumps, and automatic ledge climbs with the real
// controller. Motion beyond the first landing belongs to that next surface.
function canTraverse(stage, from, to, switches) {
  const horizontal = Math.max(to.x - from.x - from.w, from.x - to.x - to.w);
  if (horizontal > 325 || from.y - to.y > 174) return false;

  const approach = to.x + to.w / 2 >= from.x + from.w / 2 ? 1 : -1;
  for (const dir of [approach, -approach]) {
    const edge = dir === 1 ? from.x + from.w : from.x;
    const targetX = to.x + to.w / 2;
    const samples = new Set([edge - dir * 8, edge - dir * 32, edge - dir * 75,
      targetX, targetX - dir * 50, targetX - dir * 112]);
    for (const x of samples) {
      if (x < Math.max(28, from.x + 5) || x > from.x + from.w - 5) continue;
      for (const [speed, jump, reverseAfter] of [
        [WALK_SPEED, false], [0, true], [WALK_SPEED, true], [RUN_SPEED, true],
        [WALK_SPEED, true, 18], [RUN_SPEED, true, 20],
      ]) {
        const run = speed === RUN_SPEED;
        const player = createPlayer(x, from.y);
        Object.assign(player, { dir, vx: speed * dir, platform: from.id, jumpSupport: from });
        for (let frame = 0; frame < 110; frame++) {
          const move = frame > reverseAfter && !player.ledge ? -dir : dir;
          stepPlayer(player, {
            left: move === -1, right: move === 1, run, jump, jumpPressed: jump && frame === 0,
          }, FRAME, stage.platforms, switches);
          if (player.grounded && player.platform === to.id) return true;
          if (player.grounded && (jump || player.platform !== from.id)) break;
          if (player.y > Math.max(from.y, to.y) + 115) break;
        }
      }
    }
  }
  return false;
}

function explore(stage, switches = new Set()) {
  const visited = new Set(support(stage, stage.spawn.x, stage.spawn.y));
  // Additions to a Set are visited during iteration.
  for (const from of visited) {
    for (const to of stage.platforms) {
      if (!visited.has(to) && (!to.requires || switches.has(to.requires))
        && canTraverse(stage, from, to, switches)) visited.add(to);
    }
  }
  return visited;
}

test("campaign exposes 38 separate authored stages and fresh playable data", () => {
  assert.equal(STAGES.length, 38);
  assert.deepEqual([...new Set(STAGES.map(({ region }) => region))],
    ["city", "bridge", "forest", "canal", "garden", "cave", "observatory", "mills", "lanternworks", "saltworks", "belfry", "home"]);
  for (const key of ["id", "title", "description", "goal", "seed"]) {
    assert.ok(unique(STAGES.map((stage) => stage[key])), key);
  }
  const stages = STAGES.map(({ index }) => createStage(index));
  assert.ok(unique(stages.map(({ platforms }) => JSON.stringify(
    platforms.map(({ x, y, w }) => [x, y, w]),
  ))));
  for (const stage of stages) {
    const route = stage.platforms.filter(({ optional }) => !optional);
    assert.ok(stage.exit.x - stage.spawn.x >= 10_000 && stage.end <= 13_000, stage.title);
    assert.ok(route.length >= 26 && stage.platforms.length - route.length >= 12, stage.title);
    assert.equal(route.at(-1).x + route.at(-1).w, stage.end, stage.title);
    assert.ok(route.every((surface, index) => !index ||
      surface.x >= route[index - 1].x + route[index - 1].w), stage.title);
    assert.ok(stage.checkpoints.length >= 6, stage.title);
    assert.ok(stage.checkpoints.every(({ x }, index) => !index ||
      x > stage.checkpoints[index - 1].x && x - stage.checkpoints[index - 1].x <= 3100), stage.title);
  }
  assert.equal(stages.at(-1).interactions[0].kind, "home");
  assert.throws(() => createStage(-1), RangeError);
  assert.throws(() => createStage(STAGES.length), RangeError);

  const first = createStage(0);
  first.platforms[0].w = 20;
  first.memories[0].text = "";
  first.entities[0].x = -1;
  first.checkpoints[0].x = -1;
  assert.deepEqual(createStage(0), stages[0]);
});

test("campaign geometry and entity references are valid", () => {
  const knownTypes = new Set(["crate", "plate", "rope", "basket", "boat", "crow", "cover",
    "wind", "train", "flood", "kitten", "guardian", "bell", "lantern", "fragile", "beam", "gate", "mouse",
    "valve", "melody", "chime"]);
  const usedTypes = new Set();
  for (const { index, title } of STAGES) {
    const stage = createStage(index);
    const { end, exit, spawn, platforms, checkpoints, entities, memories } = stage;
    assert.ok(unique(platforms.map(({ id }) => id)), title);
    assert.ok(unique(entities.map(({ id }) => id)), title);
    const switches = new Set(entities.flatMap(({ id, type, controls }) =>
      controls ? [controls] : type === "kitten" ? [id] : []));
    for (const ref of [...exit.requires, ...[...platforms, ...entities].flatMap((item) => item.requires ?? [])]) {
      assert.ok(!ref || switches.has(ref), `${title}: ${ref}`);
    }

    assert.equal(memories.length, 3, title);
    assert.ok(unique(memories.map(({ id }) => id)), title);
    assert.ok(platforms.some((surface) => surface.optional), title);
    for (const { x, y, w } of platforms) {
      assert.ok(x >= 0 && x + w <= end && w > 0 && y > 0 && y <= 600, title);
    }
    for (const { x, y } of [exit, spawn, ...checkpoints]) {
      assert.ok(support(stage, x, y).length, `${title}: support at ${x},${y}`);
    }
    for (const entity of entities) {
      const { id, type, x, y, w = 0, range = 0, platformId } = entity;
      assert.ok(knownTypes.has(type), id);
      usedTypes.add(type);
      assert.ok(x >= 0 && x < end && y > 0 && y <= 600, id);
      if (entity.drain) assert.ok(switches.has(entity.drain), id);
      if (type === "chime") {
        assert.ok(entities.some((item) => item.type === "melody" &&
          item.id === entity.puzzle && item.sequence.includes(entity.note)), id);
      }
      if (type === "basket" || type === "boat") {
        assert.ok(x - w / 2 > 0 && x + range + w / 2 < end, id);
      } else if (type === "fragile") {
        assert.ok(support(stage, x, y).some(({ id }) => id === platformId), id);
      } else if (!["wind", "flood", "train", "beam"].includes(type)) {
        assert.ok(support(stage, x, y).length, id);
      }
    }

    // The automatic follow controller jumps from one main surface to the next.
    if (entities.some(({ type }) => type === "kitten")) {
      const kitten = entities.find(({ type }) => type === "kitten");
      const route = platforms.filter(({ optional, x, w }) => !optional && x + w > kitten.x);
      for (let i = 1; i < route.length; i++) {
        const from = route[i - 1];
        const to = route[i];
        assert.ok(to.x - (from.x + from.w) <= 140 && Math.abs(from.y - to.y) <= 72,
          `${title}: kitten cannot go from ${from.id} to ${to.id}`);
      }
    }
  }
  assert.deepEqual(usedTypes, knownTypes);
});

for (const { index, title } of STAGES) {
  test(`stage ${index + 1} — ${title}: switches, memories and exit are reachable`, () => {
    const stage = createStage(index);
    const switches = new Set();
    let reached = explore(stage, switches);
    const reachable = ({ x, y }) => support(stage, x, y).some((surface) => reached.has(surface));
    let activated;

    do {
      activated = false;
      for (const entity of stage.entities) {
        const { type, controls } = entity;
        if (!controls || switches.has(controls) || !reachable(entity)) continue;
        if (entity.requires && !switches.has(entity.requires)) continue;
        if (type === "plate") {
          const crate = stage.entities.find((item) => item.type === "crate" && item.y === entity.y);
          assert.ok(crate && reachable(crate), entity.id);
          assert.ok(support(stage, entity.x, entity.y).some((surface) =>
            crate.x - 55 > surface.x && crate.x < entity.x && entity.x + 38 < surface.x + surface.w),
          `${entity.id}: space to push crate from behind`);
        }
        if (type === "rope") {
          assert.ok(support(stage, entity.x, entity.y).some((surface) =>
            entity.x - 44 > surface.x && entity.x + 44 < surface.x + surface.w),
          `${entity.id}: space to pull rope`);
        }
        if (type === "melody") {
          for (const note of new Set(entity.sequence)) {
            const chimes = stage.entities.filter((item) =>
              item.type === "chime" && item.puzzle === entity.id && item.note === note);
            assert.equal(chimes.length, 1, `${entity.id}: bell ${note}`);
            assert.ok(reachable(chimes[0]), chimes[0].id);
          }
        }
        switches.add(controls);
        activated = true;
      }
      if (activated) reached = explore(stage, switches);
    } while (activated);

    for (const kitten of stage.entities.filter(({ type }) => type === "kitten")) {
      assert.ok(reachable(kitten), kitten.id);
      if (stage.exit.requires.includes(kitten.id)) switches.add(kitten.id);
    }
    assert.ok(stage.exit.requires.every((flag) => switches.has(flag)), "exit requirements");
    assert.ok(reachable(stage.exit), "exit landing");
    for (const checkpoint of stage.checkpoints) assert.ok(reachable(checkpoint), `checkpoint ${checkpoint.x}`);
    for (const memory of stage.memories) {
      assert.ok(reached.size > 0 && [...reached].some(({ x, y, w }) =>
        x <= memory.x && memory.x <= x + w && Math.abs(y - 30 - memory.y) < 44),
      `memory ${memory.id} at ${memory.x},${memory.y}`);
    }
    const branches = stage.platforms.filter(({ optional }) => optional);
    for (const branch of branches) {
      assert.ok(reached.has(branch), `optional branch ${branch.id} at ${branch.x},${branch.y}`);
    }
  });
}

test("each escorted kitten can follow the live controller through its entire level", () => {
  for (const { index, title } of STAGES) {
    const stage = createStage(index);
    const kitten = stage.entities.find(({ type }) => type === "kitten");
    if (!kitten) continue;

    const adventure = new Adventure(stage);
    const player = createPlayer(kitten.x - 45, kitten.y);
    adventure.update(player, { action: true }, FRAME);
    const gate = stage.entities.find(({ requires }) => requires === kitten.id);
    // The stand-in waits on the approach side of a gate it cannot open yet.
    player.x = gate ? gate.x - 17 : stage.exit.x;
    player.y = stage.exit.y;
    const directTime = (player.x - kitten.x) / (kitten.speed ?? 155);
    for (let frame = 0; frame < (directTime + 12) / FRAME && !adventure.isOpen(kitten.id); frame++) {
      adventure.update(player, {}, FRAME);
    }
    assert.ok(adventure.isOpen(kitten.id), `${title}: ${JSON.stringify(adventure.serialize().kittens)}`);
  }
});

test("the live controller solves every required interaction and shelter", () => {
  for (const { index, title } of STAGES) {
    const stage = createStage(index);
    if (!stage.exit.requires.length || stage.entities.some(({ type }) => type === "kitten")) continue;
    const adventure = new Adventure(stage);

    for (const entity of stage.entities) {
      if (entity.type === "crate" || entity.type === "rope") {
        const rope = entity.type === "rope";
        const plate = stage.entities.find(({ type }) => type === "plate");
        const flag = rope ? entity.controls : plate.controls;
        const player = createPlayer(entity.x - (rope ? 18 : (entity.w ?? 50) / 2 + 23), entity.y);
        const input = { interact: true, left: rope, right: !rope };
        for (let frame = 0; frame < 180 && !adventure.solved.has(flag); frame++) {
          stepPlayer(player, input, FRAME, stage.platforms, adventure.switches);
          adventure.update(player, input, FRAME);
        }
        assert.ok(adventure.solved.has(flag), `${title}: ${flag}`);
      }

      if (entity.controls && ["bell", "lantern", "mouse"].includes(entity.type)) {
        adventure.update(createPlayer(entity.x, entity.y), { action: true }, FRAME);
        assert.ok(adventure.solved.has(entity.controls), `${title}: ${entity.controls}`);
      }
      if (entity.type === "valve") {
        const player = createPlayer(entity.x, entity.y);
        for (let frame = 0; frame < 60 && !adventure.solved.has(entity.controls); frame++) {
          adventure.update(player, { interact: true }, FRAME);
        }
        assert.ok(adventure.solved.has(entity.controls), entity.id);
      }
      if (entity.type === "melody") {
        for (const note of entity.sequence) {
          const bell = stage.entities.find((item) => item.puzzle === entity.id && item.note === note);
          assert.equal(adventure.update(createPlayer(bell.x, bell.y), { action: true }, FRAME).chime, note);
        }
        assert.ok(adventure.solved.has(entity.controls), entity.id);
      }
      if (entity.variant === "rain-shelter") {
        const player = createPlayer(entity.x + entity.w / 2, entity.y);
        for (let frame = 0; frame < 3 / FRAME; frame++) adventure.update(player, {}, FRAME);
        assert.ok(adventure.solved.has(entity.controls), `${title}: ${entity.controls}`);
      }
    }

    assert.ok(stage.exit.requires.every((flag) => adventure.solved.has(flag)), title);
    const { x, y } = stage.exit;
    assert.ok(adventure.update(createPlayer(x, y), {}, FRAME).completed, title);
  }
});
