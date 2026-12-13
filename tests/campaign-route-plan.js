import assert from "node:assert/strict";
import { Adventure } from "../src/adventure.js";
import { createStage } from "../src/campaign.js";
import { createPlayer, stepPlayer } from "../src/physics.js";

const FRAME = 1 / 120;
const maxFrames = 300 / FRAME;

export function start(index) {
  const stage = createStage(index);
  return {
    adventure: new Adventure(stage),
    player: createPlayer(stage.spawn.x, stage.spawn.y),
    frames: 0,
    lastMeow: -Infinity,
  };
}

export function advance(state, input, actions) {
  const { adventure, player } = state;
  if (state.frames++ >= maxFrames) throw new Error("walkthrough exceeded 300 game seconds");
  actions?.push(input);
  const event = adventure.update(player, input, FRAME);
  if (event.reset) return false;
  stepPlayer(player, input, FRAME, adventure.stage.platforms, adventure.switches);
  player.x = Math.min(player.x, adventure.stage.end);
  return player.y <= 1040;
}

// Route planning clones only the current state. The accepted commands are
// replayed from the original spawn in the actual test below.
function trial(state, plan) {
  const { commands: history, ...snapshot } = state;
  const draft = structuredClone(snapshot);
  Object.setPrototypeOf(draft.adventure, Adventure.prototype);
  const commands = [];
  if (!plan(draft, commands)) return false;
  Object.assign(state, draft);
  state.commands = history.concat(commands);
  return true;
}

function control(state, input, commands) {
  const { player, adventure } = state;
  const caution = adventure.entities.some((e) =>
    e.type === "beam" && player.x >= e.x && player.x <= e.x + e.w
      && Math.abs(e.y - player.y) < 19);
  const crowNearby = adventure.crows.some((e) => !e.active &&
    Math.abs(e.x - player.x) < 216 && Math.abs(e.y - player.y) < 114);
  const meow = !input.interact && crowNearby && adventure.time - state.lastMeow >= 0.6;
  if (meow) state.lastMeow = adventure.time;
  return advance(state, { ...input, slow: input.slow || caution, action: input.action || meow }, commands);
}

function moveInput(direction, run = true) {
  return { left: direction < 0, right: direction > 0, run };
}

function groundAt(state) {
  const { adventure, player } = state;
  if (!player.grounded) return;
  return adventure.stage.platforms.find(({ id }) => id === player.platform)
    ?? adventure.groundAt(player.x, player.y, 3);
}

function wait(state, seconds, commands) {
  const { adventure, player } = state;
  const crouch = { down: true };
  for (let frame = 0; frame < Math.round(seconds / FRAME); frame++) {
    if (!control(state, adventure.sheltered(player, crouch) ? crouch : {}, commands)) return false;
    if (state.adventure.completed) break;
  }
  return true;
}

function walkTo(state, point, commands, { run = true, tolerance = 9 } = {}) {
  const { player, adventure } = state;
  const maxSteps = Math.ceil((Math.abs(player.x - point.x) / 90 + 2.7) / FRAME);
  for (let frame = 0; frame < maxSteps; frame++) {
    if (adventure.completed || (player.grounded && Math.abs(player.x - point.x) <= tolerance
      && Math.abs(player.y - point.y) < 18)) return true;
    if (!control(state, moveInput(Math.sign(point.x - player.x), run), commands)) return false;
  }
  return false;
}

function jumpTo(state, target, lead, run, hold, commands) {
  const current = groundAt(state);
  if (!current) return false;
  const { player } = state;
  const inside = (x, surface) => x >= surface.x && x <= surface.x + surface.w;
  const overlap = Math.min(current.x + current.w, target.x + target.w) - Math.max(current.x, target.x);
  const dir = target.x + target.w / 2 >= player.x ? 1 : -1;
  const edge = dir > 0 ? current.x + current.w : current.x;
  const headTo = overlap > 20
    ? Math.max(current.x + 8, Math.min(current.x + current.w - 8,
      target.x + Math.min(target.w / 2, 40) - dir * (lead + 35)))
    : edge - dir * lead;
  const launch = current.fragile && (headTo - player.x) * dir < 0 ? player.x : headTo;
  if (!walkTo(state, { x: launch, y: current.y }, commands, { run, tolerance: 5 })) return false;
  const walk = moveInput(dir, run);
  const frames = Math.round(2.1 / FRAME);
  for (let frame = 0; frame < frames; frame++) {
    // When climbing from below an overlapping platform, brake the forward
    // motion in time to land on its top instead of overshooting it.
    const braking = overlap > 20 && inside(player.x + player.vx * 0.2, target);
    if (!control(state,
      { ...(braking && !player.ledge ? moveInput(0, run) : walk), jump: frame < hold, jumpPressed: frame === 0 },
      commands)) return false;
    if (player.grounded) return player.platform === target.id;
  }
  return false;
}

function dropTo(state, target, run, commands) {
  const { player } = state;
  const direction = target.x + target.w / 2 > player.x ? 1 : -1;
  const input = moveInput(direction, run);
  for (let frame = 0; frame < 360; frame++) {
    if (!control(state, input, commands)) return false;
    if (player.grounded && player.platform === target.id) return true;
    if (player.y > target.y + 24) return false;
  }
  return false;
}

function jumpWithinOverlap(state, target, commands) {
  const { player } = state;
  const current = groundAt(state);
  const left = Math.max(current.x, target.x);
  const right = Math.min(current.x + current.w, target.x + target.w);
  if (right - left < 40 || target.y >= current.y || current.y - target.y > 112) return false;
  const x = (left + right) / 2;
  if (!walkTo(state, { x, y: current.y }, commands, { run: false }) || !wait(state, 0.16, commands)) return false;
  for (let frame = 0; frame < 110; frame++) {
    const gap = x - player.x - player.vx * 0.15;
    const move = Math.abs(gap) > 15 ? Math.sign(gap) : 0;
    if (!control(state, { ...moveInput(move, false), jump: true, jumpPressed: frame === 0 }, commands)) return false;
    if (player.grounded) return player.platform === target.id;
  }
  return false;
}

function crossDirectly(state, target, safeBank) {
  const current = groundAt(state);
  if (!current) return false;
  if (current.id === target.id) return true;
  const gap = Math.max(target.x - (current.x + current.w), current.x - (target.x + target.w));
  if (gap > 307 || current.y - target.y > 152) return false;
  const attempt = (plan) => trial(state, (draft, commands) => {
    if (!plan(draft, commands)) return false;
    if (!safeBank) return true;
    draft.commands = [];
    if (!crossDirectly(draft, safeBank)) return false;
    commands.push(...draft.commands);
    return true;
  });
  if (attempt((draft, commands) => jumpWithinOverlap(draft, target, commands))) return true;
  // Statically adjacent platforms need no jump.
  if (gap <= 2 && Math.abs(current.y - target.y) <= 22 && attempt(
    (draft, commands) => walkTo(draft, { x: target.x + target.w / 2, y: target.y }, commands))) return true;

  const hazard = state.adventure.entities.find((e) =>
    ["train", "flood", "crow", "wind"].includes(e.type) && e.x - 390 < target.x
      && e.x + (e.w ?? 0) + 390 > current.x);
  const timings = hazard ? [0, 0.65, 1.3, 2.2, 3.2, 4.2, 5.4, 6.6]
    : state.player.stamina < 0.4 && !current.fragile ? [0, 2.6, 4.1] : [0];
  const jumps = [[16, true, 120], [30, true, 120], [50, true, 120], [4, true, 120],
    [16, false, 120], [45, false, 120], [78, true, 120],
    [8, true, 0], [20, true, 0], [16, true, 9], [32, true, 21],
    [6, false, 0], [16, false, 4], [4, false, 12], [30, false, 18],
    [-6, true, 120], [-10, false, 120], [52, false, 0], [89, true, 30]];
  for (const delay of timings) {
    if (gap < 130 && target.y - current.y > 20 && attempt(
      (draft, commands) => wait(draft, delay, commands) && dropTo(draft, target, true, commands))) return true;
    for (const [lead, run, hold] of jumps) {
      if (attempt((draft, commands) =>
        wait(draft, delay, commands) && jumpTo(draft, target, lead, run, hold, commands))) return true;
    }
  }
  return false;
}

function cross(state, target, safeBank) {
  if (crossDirectly(state, target, safeBank)) return true;
  const { x, y } = state.player;
  const branches = state.adventure.stage.platforms.filter((s) => s.optional &&
    Math.abs(s.y - y) < 126 && s.x + s.w > x - 65 && s.x < target.x + 185);
  for (const branch of branches) {
    if (trial(state, (draft, commands) => {
      draft.commands = [];
      if (!crossDirectly(draft, branch) || !crossDirectly(draft, target, safeBank)) return false;
      commands.push(...draft.commands);
      return true;
    })) return true;
  }
  return false;
}

function routePoint(state, point) {
  const { stage } = state.adventure;
  return stage.platforms.find((s) => !s.optional && !s.adventure && s.y === point.y
    && s.x <= point.x && point.x <= s.x + s.w);
}

function preferredRoute(stage) {
  const route = stage.platforms.filter((s) => !s.optional && !s.adventure);
  const branches = stage.platforms.filter(({ optional }) => optional);
  for (const hazard of stage.entities) {
    if (hazard.type === "flood" && hazard.w > 800) {
      // Above a long tidal channel there is a continuous line of dry balconies.
      const end = hazard.x + hazard.w;
      const low = route.filter((s) => s.x >= hazard.x && s.x < end && s.y > hazard.y + 10);
      const high = branches.filter((s) => s.x >= hazard.x && s.x < end && s.y < hazard.y - 20);
      if (low.length && high.length) route.splice(route.indexOf(low[0]), low.length, ...high);
    }
    if (hazard.type === "wind" && (hazard.force ?? -550) <= -500 && hazard.h >= 175) {
      // Climb into the lee above an exposed landing at the foot of a steep jump.
      const edge = hazard.x + hazard.w;
      const start = route.findIndex((s) => s.x <= edge && s.x + s.w > edge);
      const bank = route[start];
      const next = route[start + 1];
      if (bank && next && bank.y - next.y > 60) {
        const shelter = branches.filter((s) => s.x >= bank.x && s.x < next.x && s.y < bank.y - 60);
        route.splice(start + 1, 0, ...shelter);
      }
    }
  }
  return route;
}

function travel(state, point) {
  const { stage } = state.adventure;
  const route = preferredRoute(stage);
  const target = routePoint(state, point);
  const bank = groundAt(state);
  if (!target || !bank) return false;
  const first = route.findIndex(({ id }) => id === bank.id);
  const last = route.indexOf(target);
  const dir = Math.sign(last - first);
  const approach = first < 0 ? last : first + dir;
  for (let index = approach; dir && index >= 0 && index < route.length; index += dir) {
    const landing = route[index];
    const unstableGround = landing.fragile || stage.entities.some(({ type, x, y, w }) =>
      type === "flood" && landing.y > y + 10 && landing.x < x + w && landing.x + landing.w > x);
    const safeBank = unstableGround && index !== last ? route[index + dir] : undefined;
    if (!cross(state, landing, safeBank)) {
      state.blocked = landing;
      return false;
    }
    if (safeBank) index += dir;
    if (index === last) break;
  }
  if (state.adventure.completed) return true;
  for (const delay of [0, 0.7, 1.6, 2.8, 4, 5.5]) {
    if (trial(state, (draft, commands) => wait(draft, delay, commands) &&
      walkTo(draft, point, commands))) return true;
  }
  return false;
}

export function describe(state) {
  const { player, adventure } = state;
  return `x=${player.x.toFixed(1)} y=${player.y.toFixed(1)} support=${player.platform} t=${adventure.time.toFixed(1)}`;
}

export function planCampaignRoute(index) {
  const state = { ...start(index), commands: [] };
  const { stage } = state.adventure;
  const travelTo = (point, purpose) => assert.ok(travel(state, point),
    `${purpose} from ${describe(state)}; next landing ${JSON.stringify(state.blocked)}`);

  if (index === 0) {
    const memory = stage.memories[0];
    const ledge = stage.platforms.find((s) => s.optional && memory.x >= s.x &&
      memory.x <= s.x + s.w && Math.abs(s.y - 25 - memory.y) < 40);
    assert.ok(ledge && cross(state, ledge), `memory ledge from ${describe(state)}`);
    const reachedMemory = trial(state, (draft, commands) =>
      walkTo(draft, { x: memory.x, y: ledge.y }, commands, { run: false }));
    assert.ok(reachedMemory, `first memory from ${describe(state)}`);
    const roof = stage.platforms.find((s) => !s.optional && !s.adventure && s.x > ledge.x);
    assert.ok(roof && cross(state, roof), `return to the main route from ${describe(state)}`);
  }

  for (const entity of stage.entities) {
    const { type, x, y, id } = entity;
    if (type === "crate" || type === "rope") {
      const rope = type === "rope";
      const flag = rope ? entity.controls : stage.entities.find((e) => e.type === "plate").controls;
      travelTo({ x: x - (rope ? 18 : (entity.w ?? 50) / 2 + 38), y }, id);
      assert.ok(trial(state, (draft, commands) => {
        for (let frame = 0; frame < 360; frame++) {
          if (draft.adventure.solved.has(flag)) return true;
          if (!control(draft, { ...moveInput(rope ? -1 : 1, false), interact: true }, commands)) return false;
        }
        return false;
      }), `operate ${id} from ${describe(state)}`);
    } else if (type === "valve") {
      travelTo({ x: x - 22, y }, id);
      assert.ok(trial(state, (draft, commands) => {
        for (let frame = 0; frame < 1 / FRAME; frame++) {
          if (draft.adventure.solved.has(entity.controls)) return true;
          if (!control(draft, { interact: true }, commands)) return false;
        }
        return false;
      }), `turn ${id} from ${describe(state)}`);
    } else if (type === "melody") {
      for (const note of entity.sequence) {
        const bell = stage.entities.find((item) => item.puzzle === id && item.note === note);
        travelTo({ x: bell.x - 19, y: bell.y }, bell.id);
        assert.ok(trial(state, (draft, commands) => control(draft, { action: true }, commands)),
          `ring ${bell.id} from ${describe(state)}`);
      }
      assert.ok(state.adventure.solved.has(entity.controls), `play ${id}`);
    } else if (entity.variant === "rain-shelter") {
      travelTo({ x: x + entity.w / 2, y }, id);
      assert.ok(trial(state, (draft, commands) =>
        wait(draft, 3, commands) && draft.adventure.solved.has(entity.controls)),
        `wait under ${id} from ${describe(state)}`);
    } else if (type === "kitten" || (entity.controls && ["bell", "lantern", "mouse"].includes(type))) {
      travelTo({ x: x - 25, y }, id);
      assert.ok(trial(state, (draft, commands) => control(draft, { action: true }, commands)),
        `interact with ${id} from ${describe(state)}`);
    } else if (type === "gate" && stage.entities.some((e) => e.type === "kitten" && e.id === entity.requires)) {
      travelTo({ x: x - 40, y }, id);
      assert.ok(trial(state, (draft, commands) => {
        for (let frame = 0; frame < 22 / FRAME; frame++) {
          if (draft.adventure.isOpen(entity.requires)) return true;
          if (!control(draft, {}, commands)) return false;
        }
        return false;
      }), `escort to ${id} from ${describe(state)}`);
    }
  }

  travelTo(stage.exit, "exit");
  assert.ok(state.adventure.completed || trial(state, (draft, commands) =>
    wait(draft, 26, commands) && draft.adventure.completed), `exit stayed closed at ${describe(state)}`);

  return state.commands;
}
