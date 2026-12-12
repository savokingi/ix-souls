import { clamp, damp, lerp, smooth } from "./math.js";

export const GRAVITY = 1280;
export const JUMP_SPEED = 548;

export const WALK_SPEED = 180;
export const RUN_SPEED = 318;
const SPRINT_BUILDUP = 5;
const SPRINT_DRAIN_START = 0.036;
const SPRINT_DRAIN_SUSTAINED = 0.115;
const TOUCH_RUN_START = 0.46;
const TOUCH_RUN_FULL = 1.14;
const RECOVERY_DELAY = 0.85;
const BODY_HALF_WIDTH = 16;
const FOOT_REACH = 17;
const COYOTE_TIME = 0.115;
const GRAB_DEPTH = 64;
const HANG_DISTANCE = 24;
const HANG_DEPTH = 52;
const HANG_SETTLE_TIME = 0.14;
const CLIMB_DURATION = 0.65;
const REGRAB_COOLDOWN = 0.28;

export function createPlayer(x = 180, y = 552) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    accel: 0,
    drive: 0,
    driveDir: 0,
    driveRun: false,
    touchRunTime: 0,
    stamina: 1,
    sprintTime: 0,
    fatigue: 0,
    exhausted: false,
    recovery: 0,
    dir: 1,
    grounded: true,
    motion: "ground",
    coyote: COYOTE_TIME,
    jumpBuffer: 0,
    jumpHeld: false,
    stride: 0,
    idle: 0,
    sit: 0,
    landing: 0,
    action: 0,
    platform: null,
    jumpSupport: null,
    ledge: null,
    ledgeCooldown: 0,
    hangStart: null,
    hangTime: 0,
    climbStart: null,
    climbT: 0,
  };
}

function isActive(surface, switches) {
  return !surface.requires || switches.has(surface.requires);
}

function hasClosedCrossing(from, to, platforms, switches) {
  if (!from) return false;
  const near = Math.min(from.x + from.w, to.x + to.w);
  const far = Math.max(from.x, to.x);
  return (
    near < far &&
    platforms.some(
      (surface) =>
        surface.x === near &&
        surface.x + surface.w === far &&
        !isActive(surface, switches),
    )
  );
}

function accelerate(p, move, input, dt, sprint) {
  const { run, slow } = input;
  const reversing = move * p.vx < 0;
  const wantsRun = Boolean(run && !slow && !p.exhausted);
  if (!move || move !== p.driveDir || wantsRun && !p.driveRun) p.drive = 0;
  p.driveDir = move;
  p.driveRun = wantsRun;
  if (move && p.grounded && !reversing)
    p.drive = Math.min(1, p.drive + dt / lerp(0.32, 0.52, run && !slow ? 1 : sprint));
  const reserve = smooth(0, 0.3, p.stamina);
  const speed = slow ? 100 : lerp(WALK_SPEED, lerp(238, RUN_SPEED, reserve), sprint);
  // Build effort before reaching a full stride. Braking stays responsive.
  const response = p.grounded ? (move ? 9 : 16) : move ? 6.5 : 2.8;
  const rate = p.grounded
    ? reversing ? 2200 : move ? lerp(240, 1100, smooth(0, 1, p.drive)) : 2100
    : 1050;
  const target = move * speed;
  const delta = damp(p.vx, target, response, dt) - p.vx;
  p.vx += clamp(delta, -rate * dt, rate * dt);
  if (Math.abs(p.vx) < 0.6) p.vx = 0;
  if (move * p.vx >= 8) p.dir = move;
}

function updateStamina(p, input, move, dt, oldX, wasGrounded, result, sprint) {
  const speed = dt > 0 ? Math.abs(p.x - oldX) / dt : 0;
  const pace = wasGrounded && !p.ledge && sprint > 0 && !input.slow &&
    !input.down && !p.exhausted
      ? smooth(WALK_SPEED, RUN_SPEED, Math.min(move * p.vx, speed)) : 0;
  p.sprintTime = Math.min(SPRINT_BUILDUP, p.sprintTime + pace * dt);
  const exertion = smooth(0, SPRINT_BUILDUP, p.sprintTime);
  const sprintCost = lerp(SPRINT_DRAIN_START, SPRINT_DRAIN_SUSTAINED, exertion) * pace * dt;
  const spent = sprintCost + (result.jumped ? 0.045 : 0) + (result.climbed ? 0.025 : 0);
  if (spent > 0) {
    p.stamina = Math.max(0, p.stamina - spent);
    p.recovery = RECOVERY_DELAY;
  } else {
    p.recovery = Math.max(0, p.recovery - dt);
    if (p.grounded && !p.ledge && p.recovery === 0) {
      const resting = speed < 12;
      p.sprintTime = Math.max(0, p.sprintTime - dt * (resting ? 2 : 1));
      p.stamina = Math.min(1, p.stamina + dt * (resting ? 0.2 : 0.1));
    }
  }
  if (p.stamina <= 0.01) p.exhausted = true;
  else if (p.stamina >= 0.32) p.exhausted = false;
  p.fatigue = damp(p.fatigue, 1 - p.stamina, 2.5, dt);
}

function findLedge(p, approach, platforms, switches) {
  let closest = null;
  let closestGap = Infinity;
  for (const surface of platforms) {
    if (!isActive(surface, switches)) continue;
    const depth = p.y - surface.y;
    if (depth < 5 || depth > GRAB_DEPTH) continue;

    const edge = approach.dir === 1 ? surface.x : surface.x + surface.w;
    const oldGap = (edge - approach.x) * approach.dir;
    const gap = (edge - p.x) * approach.dir;
    // At full vertical extension the paws have less reach along the roof.
    const reach = lerp(28, 17, smooth(25, GRAB_DEPTH, depth));
    if (oldGap < BODY_HALF_WIDTH - 1 || gap < 0 || gap > reach) continue;
    if (hasClosedCrossing(p.jumpSupport, surface, platforms, switches))
      continue;
    if (gap < closestGap) {
      closestGap = gap;
      closest = {
        x: edge,
        y: surface.y,
        dir: approach.dir,
        platformId: surface.id,
      };
    }
  }
  return closest;
}

function stepFreeMovement(p, input, move, dt, platforms, switches, result, sprint) {
  const oldX = p.x;
  const oldY = p.y;
  const wasGrounded = p.grounded;
  p.coyote = wasGrounded ? COYOTE_TIME : Math.max(0, p.coyote - dt);
  if (input.jumpPressed) p.jumpBuffer = 0.14;
  accelerate(p, move, input, dt, sprint);

  if (p.jumpBuffer > 0 && p.coyote > 0) {
    p.vy = -JUMP_SPEED;
    p.grounded = false;
    p.coyote = 0;
    p.jumpBuffer = 0;
    result.jumped = true;
    p.jumpHeld = true;
  }
  if (!input.jump && p.jumpHeld && p.vy < -230) {
    p.vy = -230;
    p.jumpHeld = false;
  }
  p.vy += GRAVITY * dt;
  p.x = Math.max(28, p.x + p.vx * dt);
  if (p.x === 28 && p.vx < 0) { p.vx = 0; p.drive = 0; }
  p.y += p.vy * dt;
  const forward = p.dir * p.vx > 40 && move !== -p.dir && !input.down;

  // Solid building/land edges stop the body instead of letting it disappear into a cliff.
  for (const s of platforms) {
    if (!isActive(s, switches)) continue;
    if (s.oneWay) continue;
    const bottom = s.type === "wood" || s.type === "bridge" ? s.y + 18 : 1200;
    if (p.y <= s.y + 5 || p.y - 46 >= bottom) continue;
    if (oldX + BODY_HALF_WIDTH <= s.x && p.x + BODY_HALF_WIDTH > s.x) {
      p.x = s.x - BODY_HALF_WIDTH;
      p.vx = 0;
      p.drive = 0;
    } else if (
      oldX - BODY_HALF_WIDTH >= s.x + s.w &&
      p.x - BODY_HALF_WIDTH < s.x + s.w
    ) {
      p.x = s.x + s.w + BODY_HALF_WIDTH;
      p.vx = 0;
      p.drive = 0;
    }
  }
  p.grounded = false;
  p.platform = null;
  if (p.vy >= 0) {
    let best = null;
    let closedBank = null;
    for (const s of platforms) {
      if (!isActive(s, switches)) continue;
      if (
        p.x + FOOT_REACH > s.x &&
        p.x - FOOT_REACH < s.x + s.w &&
        oldY <= s.y + 1 &&
        p.y >= s.y
      ) {
        if (hasClosedCrossing(p.jumpSupport, s, platforms, switches))
          closedBank = s;
        else if (!best || s.y < best.y) best = s;
      }
    }
    if (best) {
      result.landed = p.vy > 120 ? p.vy : 0;
      p.y = best.y;
      p.vy = 0;
      p.grounded = true;
      p.platform = best.id;
      p.jumpSupport = best;
    } else if (closedBank) {
      // The bank is a cliff face until its bridge completes the crossing.
      p.x =
        p.jumpSupport.x < closedBank.x
          ? closedBank.x - BODY_HALF_WIDTH
          : closedBank.x + closedBank.w + BODY_HALF_WIDTH;
      p.vx = 0;
    } else if (
      !wasGrounded &&
      !result.jumped &&
      forward &&
      p.ledgeCooldown === 0
    ) {
      const ledge = findLedge(p, { x: oldX, dir: p.dir }, platforms, switches);
      if (ledge) {
        p.ledge = ledge;
        p.motion = "hang";
        p.hangStart = { x: p.x, y: p.y };
        p.hangTime = 0;
        p.climbT = 0;
        p.vx = 0;
        p.vy = 0;
        p.coyote = 0;
        p.jumpBuffer = 0;
        p.jumpHeld = false;
        result.grabbed = true;
        return;
      }
    }
  }
  p.motion = p.grounded ? "ground" : "air";
}

function stepLedge(p, input, move, dt, platforms, switches, result) {
  const { ledge } = p;
  const surface = platforms.find(({ id }) => id === ledge.platformId);
  const release = p.motion === "hang" && (input.down || move === -ledge.dir);
  if (!surface || !isActive(surface, switches) || release) {
    p.motion = "air";
    p.ledge = null;
    p.hangStart = null;
    p.climbStart = null;
    p.climbT = 0;
    p.ledgeCooldown = REGRAB_COOLDOWN;
    p.vx = -ledge.dir * 85;
    p.vy = 38;
    if (move === -ledge.dir) p.dir = move;
    result.dropped = true;
    return;
  }

  if (p.motion === "hang") {
    if (
      input.jumpPressed ||
      input.up ||
      (move === ledge.dir && p.hangTime >= HANG_SETTLE_TIME)
    ) {
      p.motion = "climb";
      p.climbStart = { x: p.x, y: p.y };
      p.hangStart = null;
    } else {
      p.hangTime += dt;
      const settle = smooth(0, HANG_SETTLE_TIME, p.hangTime);
      p.x = lerp(p.hangStart.x, ledge.x - ledge.dir * HANG_DISTANCE, settle);
      p.y = lerp(p.hangStart.y, ledge.y + HANG_DEPTH, settle);
    }
    return;
  }

  p.climbT = Math.min(1, p.climbT + dt / CLIMB_DURATION);
  const rise = smooth(0, 0.74, p.climbT);
  const across = smooth(0.57, 0.98, p.climbT);
  const settle = smooth(0.74, 1, p.climbT);
  const topX = ledge.x + ledge.dir * Math.min(26, surface.w / 2);
  p.x = lerp(p.climbStart.x, topX, across);
  p.y = lerp(p.climbStart.y, ledge.y - 7, rise) + 7 * settle;
  if (p.climbT === 1) {
    p.motion = "ground";
    p.ledge = null;
    p.climbStart = null;
    p.grounded = true;
    p.platform = surface.id;
    p.jumpSupport = surface;
    result.climbed = true;
  }
}

export function stepPlayer(p, input, dt, platforms, switches) {
  const oldVx = p.vx;
  const oldX = p.x;
  const wasGrounded = p.grounded;
  const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (!input.autoRun || !move || input.slow || input.down || move !== p.driveDir)
    p.touchRunTime = 0;
  else if (p.grounded)
    p.touchRunTime = Math.min(TOUCH_RUN_FULL, p.touchRunTime + dt);
  const sprint = input.slow || p.exhausted ? 0
    : input.run ? 1 : smooth(TOUCH_RUN_START, TOUCH_RUN_FULL, p.touchRunTime);
  const result = {
    jumped: false,
    landed: 0,
    grabbed: false,
    climbed: false,
    dropped: false,
  };
  p.jumpBuffer = Math.max(0, p.jumpBuffer - dt);
  p.ledgeCooldown = Math.max(0, p.ledgeCooldown - dt);
  if (p.ledge) stepLedge(p, input, move, dt, platforms, switches, result);
  else stepFreeMovement(p, input, move, dt, platforms, switches, result, sprint);
  updateStamina(p, input, move, dt, oldX, wasGrounded, result, sprint);
  p.accel = dt > 0 ? (p.vx - oldVx) / dt : 0;

  p.landing = damp(p.landing, 0, 13, dt);
  if (result.landed) p.landing = clamp(result.landed / 1050, 0, 0.7);
  p.action = Math.max(0, p.action - dt);
  if (p.grounded && Math.abs(p.vx) > 6) {
    p.stride += (Math.abs(p.vx) * dt) / 46;
    p.idle = 0;
  } else if (p.ledge) p.idle = 0;
  else p.idle += dt;
  p.sit = damp(
    p.sit,
    p.idle > 4.5 && p.grounded ? 1 : 0,
    p.idle > 4.5 ? 4 : 14,
    dt,
  );
  return result;
}
