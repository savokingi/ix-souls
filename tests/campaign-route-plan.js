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
  for (let frame = 0; frame < Math.round(seconds / FRAME); frame++) {
    if (!control(state, {}, commands)) return false;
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

function crossDirectly(state, target) {
  const current = groundAt(state);
  if (!current) return false;
  if (current.id === target.id) return true;
  const gap = Math.max(target.x - (current.x + current.w), current.x - (target.x + target.w));
  if (gap > 307 || current.y - target.y > 152) return false;
  if (trial(state, (draft, commands) => jumpWithinOverlap(draft, target, commands))) return true;
  // Statically adjacent platforms need no jump.
  if (gap <= 2 && Math.abs(current.y - target.y) <= 22 && trial(state,
    (draft, commands) => walkTo(draft, { x: target.x + target.w / 2, y: target.y }, commands))) return true;

  const hazard = state.adventure.entities.find((e) =>
    ["train", "flood", "crow", "wind"].includes(e.type) && e.x - 390 < target.x
      && e.x + (e.w ?? 0) + 390 > current.x);
  const timings = hazard ? [0, 0.65, 1.3, 2.2, 3.2, 4.2, 5.4, 6.6] : [0];
  const jumps = [[16, true, 120], [30, true, 120], [50, true, 120], [4, true, 120],
    [16, false, 120], [45, false, 120], [78, true, 120],
    [8, true, 0], [20, true, 0], [16, true, 9], [32, true, 21]];
  for (const delay of timings) {
    for (const [lead, run, hold] of jumps) {
      if (trial(state, (draft, commands) =>
        wait(draft, delay, commands) && jumpTo(draft, target, lead, run, hold, commands))) return true;
    }
  }
  return false;
}

function cross(state, target) {
  if (crossDirectly(state, target)) return true;
  const { x, y } = state.player;
  const branches = state.adventure.stage.platforms.filter((s) => s.optional &&
    Math.abs(s.y - y) < 126 && s.x + s.w > x - 65 && s.x < target.x + 185);
  for (const branch of branches) {
    if (trial(state, (draft, commands) => {
      draft.commands = [];
      if (!crossDirectly(draft, branch) || !crossDirectly(draft, target)) return false;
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

function travel(state, point) {
  const { stage } = state.adventure;
  const route = stage.platforms.filter((s) => !s.optional && !s.adventure);
  // Take the balcony above high water and use the higher, sheltered
  // platforms when climbing toward the dome.
  if (stage.entities.some(({ id }) => id === "spring-tide")) {
    route.splice(1, 3, ...stage.platforms.filter(({ id }) => id >= 7 && id <= 10));
  } else if (stage.entities.some(({ id }) => id === "dome-wind")) {
    route.splice(5, 0, ...stage.platforms.filter(({ id }) => id === 12 || id === 13));
  }
  const target = routePoint(state, point);
  const bank = groundAt(state);
  if (!target || !bank) return false;
  const first = route.findIndex(({ id }) => id === bank.id);
  const last = route.indexOf(target);
  const dir = Math.sign(last - first);
  const approach = first < 0 ? last : first + dir;
  for (let index = approach; dir && index >= 0 && index < route.length; index += dir) {
    if (!cross(state, route[index])) return false;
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
  const travelTo = (point, purpose) => assert.ok(travel(state, point), `${purpose} from ${describe(state)}`);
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
    } else if (type === "kitten" || (entity.controls && (type === "bell" || type === "lantern"))) {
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
