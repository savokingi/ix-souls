import { clamp, damp, lerp, smooth } from "./math.js";

const TAU = Math.PI * 2;
const LIMBS = [
  { front: false, far: true, fore: 1, root: -25 },
  { front: true, far: true, fore: 1, root: 23 },
  { front: false, far: false, fore: 3, root: -25 },
  { front: true, far: false, fore: 3, root: 23 },
];
const SCRATCH_PAW = LIMBS.findIndex((limb) => limb.front && !limb.far);
const SCRATCH_REACH_TIME = 0.145;
const SCRATCH_DURATION = 0.29;
const IDLE_CYCLE = 15;
const GAITS = {
  walk: { groups: [[2], [3], [0], [1]] },
  trot: {
    groups: [
      [0, 3],
      [2, 1],
    ],
    beats: [0.5, 0.5],
  },
  gallop: { groups: [[0], [2], [1], [3]], beats: [0.1, 0.38, 0.12, 0.4] },
};
const point = (x, y) => ({ x, y });
const mixPoint = (a, b, t) => point(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
const ease = (u) => {
  const t = clamp(u, 0, 1);
  return t * t * t * (10 + t * (-15 + t * 6));
};
const length = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

function motionOf(p) {
  if (p.ledge && (p.motion === "hang" || p.motion === "climb")) return p.motion;
  return p.grounded ? "ground" : "air";
}

function directionAt(rig, horizon = 0) {
  const turn = rig.turn;
  if (!turn) return { x: rig.direction, depth: 0 };
  const progress = (turn.elapsed + horizon * turn.rate) / turn.duration;
  const theta = Math.PI * smooth(0, 1, progress);
  return { x: turn.from * Math.cos(theta), depth: Math.sin(theta) };
}

function positionOf(paw) {
  return point(paw.wx, paw.wy);
}

function worldPaw(p, limb, x, y, orientation, offset = 0) {
  const width = limb.far ? -6.5 : 6.5;
  return point(
    p.x + offset + x * orientation.x + width * orientation.depth,
    p.y + y,
  );
}

function footGoal(p, rig, i, orientation = directionAt(rig), sit = rig.sitBlend) {
  const limb = LIMBS[i];
  const stagger = limb.far ? -2.25 : 2.25;
  let x = limb.root + stagger;
  let y = -1;
  x = lerp(x, limb.front ? 11 + stagger : 8 + stagger, sit);
  x = lerp(x, limb.front ? 26 + stagger : 3 + stagger, rig.sleep);
  y -= rig.sleep * (limb.front ? 1 : 3);
  if (limb.front) x += Math.max(rig.stretch * 17, rig.idleStretch * 33);
  return worldPaw(p, limb, x, y, orientation);
}

function createRig(p) {
  const sign = p.dir || 1;
  const mode = motionOf(p);
  const rig = {
    direction: sign,
    facing: sign,
    turn: null,
    gait: "idle",
    mode,
    speed: Math.abs(p.vx || 0),
    phase: 0,
    beat: 0,
    nextLift: 0,
    reposition: 0,
    elapsed: 0,
    lastX: p.x,
    lastY: p.y,
    lastVy: p.vy || 0,
    sleep: 0,
    stretch: 0,
    sitBlend: 0,
    sitTarget: 0,
    idleTime: 0,
    restMotion: 0,
    settle: 0,
    gaze: 0,
    lookAround: 0,
    sniff: 0,
    idleStretch: 0,
    grooming: null,
    groomLean: 0,
    mouthOpen: 0,
    anticipation: 0,
    sink: 0,
    pitch: 0,
    weight: 0,
    shoulderGlide: 0,
    hipGlide: 0,
    shoulderLift: 0,
    hipLift: 0,
    headStride: 0,
    headCarriage: 0,
    spinePulse: 0,
    curvature: 0,
    tailSpeed: Math.abs(p.vx || 0),
    tailYaw: sign,
    tailLift: 0,
    tailFollow: 0,
    tailCurl: 0,
    ledgeBlend: 0,
    airborne: null,
    ledge: null,
    landing: null,
    bodyTransfer: null,
    riding: false,
    ridePlatform: null,
    scratch: null,
    scratchLean: 0,
    feet: [],
    touchdowns: [],
  };
  rig.feet = LIMBS.map((_, i) => {
    const goal = footGoal(p, rig, i);
    return {
      wx: goal.x,
      wy: goal.y,
      x: (goal.x - p.x) * sign,
      y: goal.y - p.y,
      stance: mode === "ground",
      anchor: goal.x,
      anchorY: goal.y,
      registeredX: goal.x,
      registeredY: goal.y,
      contactAge: 0,
      swing: null,
    };
  });
  return rig;
}

function plant(rig, index, x, y, kind = "step") {
  const paw = rig.feet[index];
  paw.stance = true;
  paw.wx = x;
  paw.wy = y;
  paw.anchor = x;
  paw.anchorY = y;
  paw.registeredX = x;
  paw.registeredY = y;
  paw.contactAge = 0;
  paw.swing = null;
  const { front, far } = LIMBS[index];
  rig.touchdowns.push({ index, front, far, x, y, kind });
}

function swingPoint(start, target, progress, height, velocity, duration = 0, liftPeak = 0.5) {
  const t = clamp(progress, 0, 1);
  const position = mixPoint(start, target, ease(t));
  const arch = t < liftPeak
    ? 0.5 * t / liftPeak
    : 0.5 + 0.5 * (t - liftPeak) / (1 - liftPeak);
  const lift = 4 * arch * (1 - arch);
  position.y -= height * lift * lift * lift;
  if (velocity) {
    const carry = t * (1 - t) ** 3 * (1 + 3 * t) * duration;
    position.x += velocity.x * carry;
    position.y += velocity.y * carry;
  }
  return position;
}

function beginSwing(paw, target, duration, height, kind = "step", liftPeak = 0.5) {
  paw.swing = {
    start: positionOf(paw),
    target,
    duration,
    height,
    liftPeak,
    kind,
    elapsed: 0,
  };
  paw.stance = false;
}

function stepSwings(rig, dt) {
  for (const [index, paw] of rig.feet.entries()) {
    if (paw.stance) {
      paw.contactAge += dt;
      continue;
    }
    const swing = paw.swing;
    if (!swing) continue;
    swing.elapsed += dt;
    if (swing.elapsed >= swing.duration - 1e-8) {
      plant(rig, index, swing.target.x, swing.target.y, swing.kind);
    } else {
      const next = swingPoint(
        swing.start,
        swing.target,
        swing.elapsed / swing.duration,
        swing.height,
        swing.velocity,
        swing.duration,
        swing.liftPeak,
      );
      swing.lastVelocity =
        dt > 0 ? point((next.x - paw.wx) / dt, (next.y - paw.wy) / dt) : null;
      paw.wx = next.x;
      paw.wy = next.y;
    }
  }
}

function desiredGait(p, rig) {
  if (rig.turn) return "turn";
  if (
    rig.sleep > 0.18 ||
    rig.stretch > 0.44 ||
    Math.abs(p.vx || 0) < 14 ||
    rig.speed < 15
  )
    return "idle";
  if (rig.gait === "gallop" ? rig.speed > 264 : rig.speed > 284)
    return "gallop";
  if (
    rig.gait === "trot" || rig.gait === "gallop"
      ? rig.speed > 159
      : rig.speed > 186
  )
    return "trot";
  return "walk";
}

function schedule(gait, speed, crouch = 0) {
  if (gait === "walk") {
    const pace = smooth(35, 185, speed);
    const stride = 48 + speed * 0.19;
    const cycle = clamp(stride / Math.max(1, speed), 0.42, 1.18) * (1 - crouch * 0.07);
    // Same-side hind touch precedes the fore touch. The intervals are more
    // even in a low approach, and stance takes longer at lower speeds.
    const sameSide = lerp(lerp(0.25, 0.17, pace), 0.25, crouch);
    return {
      cycle,
      swing: cycle * (lerp(0.29, 0.38, pace) - 0.026 * crouch),
      advance: speed * cycle * 0.30,
      lift: lerp(4.5, 5.2, pace) - 1.35 * crouch,
      liftPeak: lerp(0.39, 0.43, pace),
      sameSide,
    };
  }
  if (gait === "trot") {
    const cycle = lerp(0.53, 0.41, smooth(136, 270, speed));
    return {
      cycle,
      swing: cycle * 0.51,
      advance: speed * cycle * 0.24,
      lift: 7.3,
    };
  }
  return { cycle: 0.405, swing: 0.266, advance: 27, lift: 10 };
}

function gaitTarget(p, rig, i, profile, duration) {
  const limb = LIMBS[i];
  const forward = rig.direction;
  const platformVelocity = (p.vx || 0) * forward;
  const brake = clamp((p.accel || 0) * forward, -2200, 0);
  const advance = Math.max(
    0,
    platformVelocity * duration + brake * duration * duration * 0.34,
  );
  const ahead = profile.advance + (limb.far ? -1.6 : 1.6);
  const goal = worldPaw(
    p,
    limb,
    limb.root + ahead,
    -1,
    { x: forward, depth: 0 },
    forward * advance,
  );
  if (rig.gait !== "walk" || limb.front) return goal;

  const fore = rig.feet[limb.fore];
  // The hind paw follows the forepaw's previous print on the same side.
  const registered = (fore.registeredX - goal.x) * forward;
  if (fore.contactAge > 0.06 && fore.contactAge < profile.cycle
    && Math.abs(fore.registeredY - goal.y) < 5) {
    const limit = 16 + (p.crouch || 0) * 7;
    const registration = (1 - smooth(8, limit, Math.abs(registered))) * 0.92;
    goal.x = lerp(goal.x, fore.registeredX - forward * 0.6, registration);
  }
  return goal;
}

function changeGait(rig, gait) {
  rig.gait = gait;
  const groups = GAITS[gait]?.groups;
  if (groups) {
    if (
      gait === "walk" &&
      rig.feet.every((paw) => paw.contactAge === rig.feet[0].contactAge)
    ) {
      rig.beat = 0;
    } else {
      const oldest = groups.map((group) =>
        Math.min(
          ...group.map((i) =>
            rig.feet[i].stance ? rig.feet[i].contactAge : -1,
          ),
        ),
      );
      rig.beat = oldest.indexOf(Math.max(...oldest));
    }
  }
  rig.nextLift = Math.max(0.013, Math.min(0.052, rig.nextLift));
}

function supportLimit(p, rig) {
  const orientation = directionAt(rig);
  let oldest = -1;
  let reach = 33.5;
  for (let i = 0; i < rig.feet.length; i++) {
    const paw = rig.feet[i];
    if (!paw.stance) continue;
    const goal = rig.gait === 'idle'
      ? footGoal(p, rig, i, orientation)
      : worldPaw(p, LIMBS[i], LIMBS[i].root, -1, orientation);
    const extension = Math.abs(paw.anchor - goal.x);
    if (extension > reach) {
      oldest = i;
      reach = extension;
    }
  }
  return oldest;
}

function reposition(p, rig, dt) {
  rig.reposition -= dt;
  const turning = Boolean(rig.turn);
  const forced = supportLimit(p, rig);
  if (rig.reposition > 0 && forced < 0) return;
  const active = rig.feet.filter((paw) => paw.swing).length;
  if (active >= (turning ? 2 : 1) && forced < 0) return;
  const duration = turning ? 0.112 : 0.146;
  const orientation = directionAt(rig, duration);
  const sitTarget = rig.sitTarget;
  const forecast = damp(rig.sitBlend, sitTarget, 9, duration);
  const goalFor = i => footGoal(p, rig, i, orientation, forecast);
  let move = forced;
  let error = turning ? 8 : 3.2;
  for (let i = 0; i < rig.feet.length && forced < 0; i++) {
    const paw = rig.feet[i];
    if (!paw.stance) continue;
    const distance = length(positionOf(paw), goalFor(i)) *
      (sitTarget > rig.sitBlend && LIMBS[i].front ? 3.5 : 1);
    if (distance > error) {
      move = i;
      error = distance;
    }
  }
  if (move >= 0) {
    const goal = goalFor(move);
    const paw = rig.feet[move];
    if (turning) {
      goal.x +=
        (p.vx || 0) * duration +
        clamp(p.accel || 0, -1800, 1800) * duration ** 2 * 0.38;
    }
    // Let a paw still braced behind the pivot take a full stride to catch up.
    const swingTime = turning && !rig.scratch
      ? clamp(length(positionOf(paw), goal) / 395, duration, 0.2)
      : duration;
    beginSwing(
      paw,
      goal,
      swingTime,
      turning ? 6.1 : 4.05,
      turning ? "turn" : "settle",
    );
    rig.reposition = turning ? 0.073 : 0.079;
  }
}

function adjustSwings(p, rig, input) {
  const reversing = Boolean(rig.turn);
  const accel = p.accel || 0;
  const settling =
    input && !input.right && !input.left && Math.abs(p.vx || 0) < 196;
  if (!reversing && Math.abs(accel) < 280) return;
  for (const [i, paw] of rig.feet.entries()) {
    const swing = paw.swing;
    if (!swing || swing.kind === "landing") continue;
    const remaining = swing.duration - swing.elapsed;
    if (remaining < 0.052) continue;

    let target;
    if (reversing || settling || !GAITS[rig.gait]) {
      const direction = directionAt(rig, remaining * 1.17);
      target = footGoal(p, rig, i, direction);
      const displacement =
        (p.vx || 0) * remaining +
        clamp(accel, -1850, 1850) * remaining ** 2 * 0.39;
      const follow = clamp(
        ((p.vx || 0) + accel * remaining * 0.73) * 0.05,
        -11,
        11,
      );
      target.x += displacement + follow;
    } else {
      target = gaitTarget(p, rig, i, schedule(rig.gait, rig.speed, p.crouch), remaining);
    }
    if (length(target, swing.target) > (reversing ? 13 : settling ? 11 : 19)) {
      // Replanning a lifted paw carries its current velocity into the new path.
      paw.swing = {
        start: positionOf(paw),
        target,
        duration: remaining,
        elapsed: 0,
        height: swing.height * 0.4,
        liftPeak: swing.liftPeak,
        velocity: swing.lastVelocity || swing.velocity,
        kind: swing.kind,
      };
    }
  }
}

function walkPaws(p, rig, dt) {
  const gait = desiredGait(p, rig);
  if (gait !== rig.gait) changeGait(rig, gait);
  if (!GAITS[gait]) {
    reposition(p, rig, dt);
    return;
  }
  const { groups, beats } = GAITS[gait];
  const profile = schedule(gait, rig.speed, p.crouch);
  rig.phase += dt / profile.cycle;
  rig.nextLift -= dt;
  const forced = supportLimit(p, rig);
  if (rig.nextLift > 0 && forced < 0) return;

  const group = groups[rig.beat];
  const ready = group.every((i) => rig.feet[i].stance);
  const emergency = forced >= 0 && (!ready || !group.includes(forced));
  if (!ready && !emergency) return;
  const stepping = emergency ? [forced] : group;
  for (const i of stepping) {
    const fore = LIMBS[i].front;
    const duration =
      profile.swing + (gait === "gallop" ? (fore ? 0.009 : -0.008) : 0);
    const clearance =
      profile.lift + (gait === "gallop" ? (fore ? 0.8 : 2.4) : 0);
    beginSwing(
      rig.feet[i],
      gaitTarget(p, rig, i, profile, duration),
      duration,
      clearance,
      "step",
      profile.liftPeak,
    );
  }
  if (!emergency) {
    const interval = gait === "walk"
      ? rig.beat % 2 === 0 ? profile.sameSide : 0.5 - profile.sameSide
      : beats[rig.beat];
    rig.nextLift += profile.cycle * interval;
    rig.nextLift = Math.max(dt, rig.nextLift);
    rig.beat = (rig.beat + 1) % groups.length;
  }
}

function takeOff(rig, jumped) {
  rig.airborne = { elapsed: 0, jumped };
  rig.landing = null;
  rig.ledge = null;
  for (const paw of rig.feet) paw.swing = null;
}

function supportDistance(p, context) {
  if (!context.platforms) return Infinity;
  let closest = Infinity;
  const forward = p.dir || 1;
  const look = p.x + (p.vx || 0) * 0.085 + forward * 21;
  for (const platform of context.platforms) {
    if (platform.requires && !context.switches?.has(platform.requires))
      continue;
    const distance = platform.y - p.y;
    if (
      distance >= -2 &&
      look >= platform.x - 12 &&
      look <= platform.x + platform.w + 12
    ) {
      closest = Math.min(closest, distance);
    }
  }
  return closest;
}

function jumpShape(p, rig, distance) {
  const age = rig.airborne?.elapsed || 0;
  const jumped = Boolean(rig.airborne?.jumped);
  const vy = p.vy || 0;
  const depart = jumped ? 1 - smooth(0.013, 0.13, age) : 0;
  const fall = smooth(32, 352, vy);
  const reach =
    distance < Infinity
      ? Math.max(
          fall * 0.34,
          (1 - smooth(1, 88, distance)) * smooth(-45, 80, vy),
        )
      : fall;
  const tuck = smooth(0.04, 0.16, age) * (1 - reach) * (jumped ? 1 : 0.47);
  return { depart, tuck, reach };
}

function airPaws(p, rig, dt, context) {
  const air = rig.airborne;
  air.elapsed += dt;
  air.distance = supportDistance(p, context);
  const { depart, tuck, reach } = jumpShape(p, rig, air.distance);
  const dir = directionAt(rig);
  for (let i = 0; i < LIMBS.length; i++) {
    const limb = LIMBS[i];
    const paw = rig.feet[i];
    const stagger = limb.far ? -2 : 3.8;
    const pushTime = limb.front || !air.jumped ? 0 : limb.far ? 0.019 : 0.032;
    if (paw.stance && air.elapsed <= pushTime) continue;
    paw.stance = false;
    const x = limb.front
      ? 35 + depart * 14 + tuck * (limb.far ? 15 : 2) + reach * 15 + stagger
      : -29 - depart * 20 + tuck * 20 + reach * 3 + stagger;
    const y = limb.front
      ? -6 - depart * 4 - tuck * (limb.far ? 16 : 9) + reach * 6 - (limb.far ? 2.5 : 0)
      : -4 + depart * 6 - tuck * 9 + reach * 3 - (limb.far ? 3 : 0);
    const goal = worldPaw(p, limb, x, y, dir);
    if(limb.front && air.distance < Infinity){
      const preparing = (1-smooth(4,72,air.distance)) * smooth(-40,120,p.vy||0);
      const landing = worldPaw(p,limb,limb.root+8+(limb.far?-3:3),-1,dir);
      goal.x = lerp(goal.x,landing.x,preparing);
    }
    const travelX = p.x - rig.lastX;
    const travelY = p.y - rig.lastY;
    const tracking = ease((air.elapsed - pushTime) / 0.092);
    const carry = lerp(0.2, 0.96, tracking);
    paw.wx = damp(paw.wx + travelX * carry, goal.x, 23, dt);
    paw.wy = damp(paw.wy + travelY * carry, goal.y, 26, dt);
  }
}

function beginLanding(p, rig, context) {
  const impact = Math.max(context.events?.landed || 0, rig.lastVy, 0);
  rig.landing = { elapsed: 0, impact: clamp(impact / 550, 0.2, 1) };
  const orientation = directionAt(rig);
  for (let i = 0; i < LIMBS.length; i++) {
    const limb = LIMBS[i];
    const paw = rig.feet[i];
    const goal = worldPaw(
      p,
      limb,
      limb.root + (limb.front ? 8 : 4) + (limb.far ? -3 : 3),
      -1,
      orientation,
    );
    if (limb.front) {
      // Retain the arriving pad's world X: the air pose already prepared the
      // landing. Recentring at contact makes a visible backward foot snap.
      plant(rig, i, paw.wx, goal.y, "landing");
    } else {
      goal.x += (p.vx || 0) * (limb.far ? 0.053 : 0.08);
      beginSwing(paw, goal, limb.far ? 0.064 : 0.094, 1.3, "landing");
    }
  }
  rig.airborne = null;
}

function enterLedge(p, rig) {
  rig.direction = p.ledge.dir;
  rig.turn = null;
  rig.ledge = {
    start: rig.feet.map(positionOf),
    elapsed: 0,
    edge: p.ledge,
    progress: p.climbT || 0,
  };
  rig.airborne = null;
  rig.landing = null;
  for (const paw of rig.feet) {
    paw.swing = null;
    paw.stance = false;
  }
}

function ledgePaws(p, rig, dt) {
  const ledge = p.ledge;
  const state = rig.ledge;
  state.elapsed += dt;
  const progress = p.motion === "climb" ? p.climbT : 0;
  state.progress = progress;
  for (let i = 0; i < LIMBS.length; i++) {
    const limb = LIMBS[i];
    const paw = rig.feet[i];
    const grip = point(
      ledge.x + ledge.dir * (limb.far ? 5 : 0.9),
      ledge.y - 0.9,
    );
    const settle = state.elapsed / (limb.far ? 0.092 : 0.122);
    let at;
    let anchored = false;
    if (limb.front) {
      const pick = limb.far ? 0.3 : 0.45;
      const place = limb.far ? 0.53 : 0.68;
      const top = point(
        ledge.x + ledge.dir * (limb.far ? 39 : 48),
        ledge.y - 0.9,
      );
      if (progress <= pick) {
        at = mixPoint(state.start[i], grip, ease(settle));
        anchored = settle >= 1;
      } else {
        at = swingPoint(grip, top, (progress - pick) / (place - pick), 5.4);
        anchored = progress >= place;
      }
    } else {
      const pull = smooth(0.02, 0.57, progress);
      const hang = point(
        ledge.x + ledge.dir * (limb.far ? -21 : -25),
        ledge.y + lerp(limb.far ? 68 : 76, limb.far ? 24 : 30, pull),
      );
      const pick = limb.far ? 0.52 : 0.62;
      const place = limb.far ? 0.78 : 0.93;
      const top = point(
        ledge.x + ledge.dir * (limb.far ? 2.5 : 9),
        ledge.y - 0.9,
      );
      if (progress <= pick) {
        at = mixPoint(state.start[i], hang, ease(settle * 0.74));
      } else {
        hang.y =
          ledge.y +
          lerp(
            limb.far ? 68 : 76,
            limb.far ? 24 : 30,
            smooth(0.02, 0.57, pick),
          );
        at = swingPoint(hang, top, (progress - pick) / (place - pick), 6.4);
        anchored = progress >= place;
      }
    }
    if (anchored) {
      if (!paw.stance || paw.anchor !== at.x || paw.anchorY !== at.y) {
        plant(rig, i, at.x, at.y, progress > 0 ? "climb" : "grip");
      }
    } else {
      paw.stance = false;
      paw.wx = at.x;
      paw.wy = at.y;
    }
  }
}

function updateBody(p, rig, dt, context) {
  const speed = rig.speed;
  let fore = 0;
  let hind = 0;
  let foreLoad = 0;
  let hindLoad = 0;
  for (let i = 0; i < LIMBS.length; i++) {
    const paw = rig.feet[i];
    if (!paw.stance) continue;
    const load = smooth(0, 0.043, paw.contactAge);
    if (LIMBS[i].front) { fore++; foreLoad += load; }
    else { hind++; hindLoad += load; }
  }
  const support = (foreLoad - hindLoad) * 0.5;
  const galloping = rig.mode === "ground" && rig.gait === "gallop";
  const crouch = p.crouch || 0;
  const stride = rig.mode === "ground" && GAITS[rig.gait]
    ? smooth(20, 118, speed) * (1 - rig.sitBlend) * (1 - 0.28 * crouch) : 0;
  const nearFront = rig.feet[3], nearHind = rig.feet[2];
  const farFront = rig.feet[1], farHind = rig.feet[0];
  const side = rig.facing;
  // Lengthen the back as the legs reach apart and flex it as they gather.
  // The actual paw spacing stays in phase even after a change of gait.
  const reach = 0.5 * (nearFront.wx + farFront.wx - nearHind.wx - farHind.wx) * side;
  const pulse = galloping ? clamp((reach - 48) / 28, -1, 1) : 0;
  const sweep = (paw, farPaw, neutral) =>
    clamp(((lerp(farPaw.wx, paw.wx, 0.78) - p.x) * side - neutral) / 30, -1, 1);
  const lift = (paw, farPaw) =>
    lerp(smooth(1, 7.2, p.y - farPaw.wy), smooth(1, 7.2, p.y - paw.wy), 0.84);
  const frontSweep = sweep(nearFront, farFront, 21);
  const hindSweep = sweep(nearHind, farHind, -25);
  rig.shoulderGlide = damp(rig.shoulderGlide, stride * frontSweep, 20, dt);
  rig.hipGlide = damp(rig.hipGlide, stride * hindSweep, 17, dt);
  rig.shoulderLift = damp(rig.shoulderLift, stride * lift(nearFront, farFront), 18, dt);
  rig.hipLift = damp(rig.hipLift, stride * lift(nearHind, farHind), 16, dt);
  const nod = rig.gait === "walk" ? Math.sin(2 * TAU * rig.phase - 0.55) * stride : 0;
  rig.headStride = damp(rig.headStride, nod * (1 - 0.55 * crouch), 19, dt);
  rig.headCarriage = damp(rig.headCarriage, stride, 12, dt);
  const landing = rig.landing;
  const sign = rig.facing;
  const brake = clamp(((p.accel || 0) * sign) / 2000, -1, 1);
  const supported = rig.mode === "ground";
  const loaded = supported ? 1 : 0;
  rig.anticipation = damp(
    rig.anticipation,
    loaded *
      (context.input?.jumpPressed ? 1 : Math.max(0, brake * 0.44)) *
      (1 - rig.sleep),
    26,
    dt,
  );
  const compress = landing
    ? landing.impact * Math.sin(Math.PI * smooth(0, 0.195, landing.elapsed))
    : 0;
  rig.weight = damp(rig.weight, support * loaded, 18, dt);
  rig.sink = damp(
    rig.sink,
    compress * 8 +
      loaded * (fore + hind === 0 ? -1.35 : 0.65) +
      rig.anticipation * 5,
    22,
    dt,
  );
  rig.pitch = damp(
    rig.pitch,
    supported
      ? -brake * 0.075 + support * 0.064 + compress * 0.1
      : clamp((p.vy || 0) / 4200, -0.17, 0.16),
    12,
    dt,
  );
  rig.spinePulse = damp(rig.spinePulse, pulse, 16, dt);
  rig.curvature = damp(
    rig.curvature,
    galloping ? -pulse * 0.82
      : support * 0.22 + (rig.hipLift - rig.shoulderLift) * 0.29,
    13,
    dt,
  );
  const air = rig.mode === "air";
  const ledge = rig.mode === "hang" || rig.mode === "climb";
  rig.tailSpeed = damp(rig.tailSpeed, speed, 5.5, dt);
  rig.tailYaw = damp(rig.tailYaw, directionAt(rig).x, 13, dt);
  rig.tailLift = damp(
    rig.tailLift,
    speed * 0.015 -
      Math.abs(rig.pitch) * 16 +
      (air ? -10 : 0) +
      (ledge ? 24 : 0),
    5.5,
    dt,
  );
  rig.tailFollow = damp(
    rig.tailFollow,
    brake * 7 + rig.spinePulse * 8 + rig.weight * 6,
    8,
    dt,
  );
  rig.tailCurl = damp(rig.tailCurl, rig.sleep * (1 - rig.stretch), 7, dt);
}

function poseEnvelope(age, start, peak, release, end) {
  return smooth(start, peak, age) * (1 - smooth(release, end, age));
}

function updateRest(p, rig, dt, context) {
  const playing = Number.isFinite(context.attention);
  const idle =
    playing &&
    rig.mode === "ground" &&
    !rig.scratch &&
    !rig.turn &&
    Math.abs(p.vx || 0) < 8 &&
    !context.input?.left &&
    !context.input?.right &&
    !context.input?.jumpPressed &&
    (p.crouch || 0) < 0.15 &&
    !p.tug &&
    rig.sleep < 0.05 &&
    rig.stretch < 0.05;
  rig.idleTime = idle ? rig.idleTime + dt : 0;
  const age = rig.idleTime;
  const softPlant = smooth(0, 0.13, age) * (1 - smooth(0.17, 0.57, age));
  rig.settle = damp(rig.settle, softPlant, 18, dt);
  const ambient = idle && !context.reducedMotion ? smooth(0.09, 0.49, age) : 0;
  rig.restMotion = damp(rig.restMotion, ambient, 10, dt);
  const attention = playing ? clamp(context.attention, -1, 1) : 0;
  const scan = rig.restMotion * Math.sin(rig.elapsed * 1.48 - 0.8) * 0.31;
  const attentionWeight =
    rig.mode === "ground" && !rig.turn
      ? 1 - 0.72 * smooth(20, 130, Math.abs(p.vx || 0))
      : 0;
  rig.gaze = damp(
    rig.gaze,
    attention * attentionWeight + scan * (1 - Math.abs(attention)),
    8,
    dt,
  );
  const gestures = idle && !context.reducedMotion && !rig.riding;
  const phase = age % IDLE_CYCLE;
  const look = gestures ? poseEnvelope(phase, 1.65, 2.1, 2.62, 3.21) : 0;
  const yawn = gestures ? poseEnvelope(phase, 8.15, 8.63, 8.96, 9.42) : 0;
  const stretch = gestures ? poseEnvelope(phase, 10.83, 11.95, 12.59, 13.65) : 0;
  const creeping = playing && !context.reducedMotion && rig.mode === "ground"
    && !rig.riding && !rig.scratch && !rig.turn
    ? smooth(0.52, 0.93, p.crouch || 0) : 0;
  const scent = creeping * (1 - smooth(18, 60, rig.speed))
    * (0.32 + 0.68 * Math.max(0, Math.sin(rig.elapsed * 7.6)) ** 4);
  rig.lookAround = damp(rig.lookAround, look, 14, dt);
  rig.mouthOpen = damp(rig.mouthOpen, yawn, 18, dt);
  rig.sniff = damp(rig.sniff, scent, 15, dt);
  rig.idleStretch = damp(rig.idleStretch, stretch * 0.96, 13, dt);
}

function groomPaw(p, rig, context) {
  const phase = rig.idleTime % IDLE_CYCLE;
  const raised = poseEnvelope(phase, 4.12, 4.68, 5.67, 6.15);
  const paw = rig.feet[SCRATCH_PAW];
  const eligible = raised > 0 && !context.reducedMotion && !rig.riding
    && !rig.scratch && rig.sitBlend > 0.91;
  if (eligible && (rig.grooming || rig.feet.every((foot) => foot.stance))) {
    rig.grooming ??= { start: positionOf(paw), raised: 0 };
    const lick = poseEnvelope(phase, 4.66, 4.83, 5.46, 5.7)
      * Math.sin((phase - 4.66) * 26);
    const muzzle = worldPaw(p, LIMBS[SCRATCH_PAW], 15 + lick * 4, -46 - lick * 2,
      directionAt(rig));
    const at = mixPoint(rig.grooming.start, muzzle, raised);
    rig.grooming.raised = raised;
    paw.wx = at.x;
    paw.wy = at.y;
    paw.stance = false;
    return true;
  }
  if (rig.grooming) {
    rig.grooming = null;
    beginSwing(paw, footGoal(p, rig, SCRATCH_PAW), 0.16, 1.5, "settle");
  }
  return false;
}

function prepareScratch(p, rig, dt, event) {
  const speed = Math.abs(p.vx || 0);
  const allowed = rig.mode === "ground" && rig.sleep < 0.1 && rig.stretch < 0.1;
  const scratch = rig.scratch;
  if (scratch && (!allowed || speed > 72)) {
    if (rig.mode === "ground" && scratch.path) {
      const paw = rig.feet[SCRATCH_PAW];
      const target = footGoal(p, rig, SCRATCH_PAW);
      target.x += (p.vx || 0) * 0.11;
      beginSwing(paw, target, 0.11, 3.5, "settle");
    }
    rig.scratch = null;
  }
  if (
    !rig.scratch &&
    allowed &&
    speed <= 60 &&
    (event?.dir === -1 || event?.dir === 1) &&
    Number.isFinite(event.reach)
  ) {
    rig.scratch = {
      dir: event.dir,
      targetX: p.x + event.dir * clamp(event.reach, 15, 55),
      wait: 0.35,
      elapsed: 0,
      path: null,
    };
  }
  if (rig.scratch && !rig.scratch.path) {
    rig.scratch.wait -= dt;
    if (rig.scratch.wait <= 0) rig.scratch = null;
  }
}

function scratchPaw(p, rig, dt) {
  const scratch = rig.scratch;
  if (!scratch) return false;
  const paw = rig.feet[SCRATCH_PAW];
  if (!scratch.path) {
    if (
      rig.turn ||
      rig.direction !== scratch.dir ||
      !paw.stance ||
      rig.feet.filter((foot) => foot.stance).length < 3
    ) {
      return false;
    }
    const relative = (paw.wx - p.x) * scratch.dir;
    scratch.path = {
      start: positionOf(paw),
      drawn: point(p.x + scratch.dir * clamp(relative - 7, 9, 25), p.y - 14),
      contact: point(scratch.targetX, p.y - 2),
    };
    paw.stance = false;
    if (rig.gait !== "idle") changeGait(rig, "idle");
  }
  scratch.elapsed += dt;
  const elapsed = scratch.elapsed;
  const { start, drawn, contact } = scratch.path;
  const recovery = footGoal(p, rig, SCRATCH_PAW);
  if (elapsed >= SCRATCH_DURATION) {
    plant(rig, SCRATCH_PAW, recovery.x, recovery.y, "settle");
    rig.scratch = null;
    return false;
  }
  const drawTime = 0.082;
  let at;
  if (elapsed < drawTime) {
    at = mixPoint(start, drawn, ease(elapsed / drawTime));
  } else if (elapsed < SCRATCH_REACH_TIME) {
    const progress = (elapsed - drawTime) / (SCRATCH_REACH_TIME - drawTime);
    at = mixPoint(drawn, contact, ease(progress));
  } else {
    const progress = (elapsed - SCRATCH_REACH_TIME) / (SCRATCH_DURATION - SCRATCH_REACH_TIME);
    at = swingPoint(contact, recovery, progress, 4.5);
  }
  paw.wx = at.x;
  paw.wy = at.y;
  return true;
}

function advanceFacing(p, rig, dt, input) {
  const intent = (input?.right ? 1 : 0) - (input?.left ? 1 : 0);
  const speed = Math.abs(p.vx || 0);
  const requested = rig.scratch?.dir || intent;
  const desired = rig.scratch?.dir || (speed < 124 && intent === -rig.direction ? intent : p.dir);
  if (rig.turn) {
    const turn = rig.turn;
    const acceleratingAway = -(p.vx || 0) * turn.from;
    // Let a new direction unwind the same pivot if the input changes midway.
    const rate = requested === turn.from ? -1 : 1 + smooth(30, 210, acceleratingAway) * 0.18;
    turn.rate = damp(turn.rate, rate, 28, dt);
    turn.elapsed += dt * turn.rate;
    if (turn.elapsed >= turn.duration) {
      rig.direction = -turn.from;
      rig.turn = null;
    } else if (turn.elapsed <= 0) {
      rig.turn = null;
    }
  } else if (desired && desired !== rig.direction) {
    const airAdjustment = rig.mode === "air" ? 0.025 : 0;
    rig.turn = {
      from: rig.direction,
      elapsed: 0,
      rate: 1,
      duration: rig.scratch ? 0.23 : lerp(0.32, 0.285, smooth(10, 124, speed)) - airAdjustment,
    };
  }
}

function ledgeMode(mode) {
  return mode === "hang" || mode === "climb";
}

function transferBody(p, rig, mode) {
  if (ledgeMode(mode) === ledgeMode(rig.mode)) return;
  const previous = {
    x: rig.lastX,
    y: rig.lastY,
    vy: rig.lastVy,
    motion: rig.mode,
    ledge: rig.ledge?.edge || p.ledge,
    climbT: rig.ledge?.progress || 0,
  };
  if (ledgeMode(rig.mode) && !previous.ledge) return;
  const from = bodyPoints(
    previous,
    rig,
    rig.elapsed,
    rig.sleep,
    rig.stretch,
    rig.sitBlend,
  );
  rig.bodyTransfer = {
    from,
    elapsed: 0,
    duration: mode === "air" ? 0.19 : 0.15,
  };
}

function updateRideContacts(p, rig, dt, context) {
  const riding = rig.mode === "ground" && Boolean(context.riding);
  if (riding && rig.riding && p.platform === rig.ridePlatform) {
    // Plant each supporting paw in the deck's frame of reference.
    const dx = context.carrierDelta?.x ?? p.x - rig.lastX - (p.vx || 0) * dt;
    const dy = context.carrierDelta?.y ?? p.y - rig.lastY;
    const carry = (position) => {
      position.x += dx;
      position.y += dy;
    };
    for (const paw of rig.feet) {
      paw.wx += dx;
      paw.wy += dy;
      paw.anchor += dx;
      paw.anchorY += dy;
      paw.registeredX += dx;
      paw.registeredY += dy;
      if (paw.swing) {
        carry(paw.swing.start);
        carry(paw.swing.target);
      }
    }
    if (rig.scratch) {
      rig.scratch.targetX += dx;
      if (rig.scratch.path) {
        const { start, drawn, contact } = rig.scratch.path;
        carry(start);
        carry(drawn);
        carry(contact);
      }
    }
  }
  rig.riding = riding;
  rig.ridePlatform = riding ? p.platform : null;
}

export function updateCatMotion(p, dt, context = {}) {
  const mode = motionOf(p);
  let rig = p.rig;
  if (
    !rig?.feet?.every((paw) => Number.isFinite(paw.wx)) ||
    Math.abs(p.x - rig.lastX) > 85 ||
    Math.abs(p.y - rig.lastY) > 95
  ) {
    rig = p.rig = createRig(p);
  }
  const from = rig.mode;
  transferBody(p, rig, mode);
  rig.touchdowns.length = 0;
  rig.elapsed += dt;
  rig.mode = mode;
  updateRideContacts(p, rig, dt, context);
  if (rig.bodyTransfer) {
    rig.bodyTransfer.elapsed += dt;
    if (rig.bodyTransfer.elapsed >= rig.bodyTransfer.duration)
      rig.bodyTransfer = null;
  }
  rig.ledgeBlend = damp(rig.ledgeBlend, ledgeMode(mode) ? 1 : 0, 15, dt);
  const bareVx = Math.abs(p.vx || 0);
  rig.speed = damp(rig.speed, bareVx, 13, dt);
  const sleep = context.sleep ?? 0;
  const stretch = context.stretch ?? 0;
  rig.sleep = damp(rig.sleep, sleep, 14, dt);
  rig.stretch = damp(rig.stretch, stretch, 14, dt);

  prepareScratch(p, rig, dt, context.events?.scratch);
  if (mode === "ground" || mode === "air")
    advanceFacing(p, rig, dt, context.input);
  updateRest(p, rig, dt, context);
  const ridingIdle =
    rig.riding &&
    bareVx < 12 &&
    !context.input?.left &&
    !context.input?.right &&
    !context.input?.jumpPressed;
  const idleSit = Number.isFinite(context.attention)
    ? smooth(0.83, 1.39, rig.idleTime) * (1 - smooth(0, 0.6, rig.idleStretch))
    : (p.sit || 0);
  const sit = ridingIdle ? 1 : idleSit;
  const sitTarget =
    mode === "ground" && !rig.scratch ? sit * (1 - sleep) * (1 - stretch) : 0;
  rig.sitTarget = sitTarget;
  const foreReady = LIMBS.every((limb,i)=>!limb.front ||
    rig.feet[i].stance && Math.abs(rig.feet[i].wx-footGoal(p,rig,i,directionAt(rig),sitTarget).x)<3.6);
  if(sitTarget<.05)rig.restPrepared=false;
  else if(foreReady)rig.restPrepared=true;
  rig.sitBlend = damp(
    rig.sitBlend,
    sitTarget > rig.sitBlend && !rig.restPrepared && !ridingIdle
      ? Math.min(sitTarget, 0.35) : sitTarget,
    9,
    dt,
  );

  if (mode === "ground") {
    if (from === "air") beginLanding(p, rig, context);
    if (from === "hang" || from === "climb") {
      rig.ledge = null;
      for (const [i, paw] of rig.feet.entries()) {
        if (!paw.stance) plant(rig, i, paw.wx, p.y - 1, "climb");
      }
    }
    adjustSwings(p, rig, context.input);
    stepSwings(rig, dt);
    if (rig.landing) {
      rig.landing.elapsed += dt;
      if (rig.landing.elapsed > 0.22) rig.landing = null;
    }
    if (!rig.landing || rig.landing.elapsed >= 0.097) {
      if (!groomPaw(p, rig, context) && !scratchPaw(p, rig, dt)) walkPaws(p, rig, dt);
    }
  } else if (mode === "air") {
    rig.grooming = null;
    if (!rig.airborne)
      takeOff(rig, context.events?.jumped ?? (p.vy || 0) < -100);
    airPaws(p, rig, dt, context);
  } else {
    rig.grooming = null;
    if (!rig.ledge) enterLedge(p, rig);
    ledgePaws(p, rig, dt);
  }

  const orientation = directionAt(rig);
  rig.facing = orientation.x < 0 ? -1 : 1;
  const scratchAge = rig.scratch?.elapsed ?? 0;
  const lunge =
    smooth(0, 0.12, scratchAge) * (1 - smooth(0.15, SCRATCH_DURATION, scratchAge));
  rig.scratchLean = damp(
    rig.scratchLean,
    lunge * (context.reducedMotion ? 0.58 : 1),
    35,
    dt,
  );
  rig.groomLean = damp(rig.groomLean, rig.grooming?.raised ?? 0, 20, dt);
  updateBody(p, rig, dt, context);
  for (const paw of rig.feet) {
    paw.x = (paw.wx - p.x) * rig.facing;
    paw.y = paw.wy - p.y;
  }
  rig.lastX = p.x;
  rig.lastY = p.y;
  rig.lastVy = p.vy || 0;
  return rig;
}

function direction(a, b) {
  const d = length(a, b) || 1;
  return point((b.x - a.x) / d, (b.y - a.y) / d);
}

function solveJoint(root, end, upper, lower, bend) {
  const d = Math.max(0.01, length(root, end));
  const axis = direction(root, end);
  const reach = clamp(d, Math.abs(upper - lower) + 1, (upper + lower) * 0.961);
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  // Bend selects the side of the joint; scaling it shortens the femur through
  // every stride. Solve the triangle with fixed anatomical segment lengths.
  const cross = Math.sqrt(Math.max(0, upper * upper - along * along)) * bend;
  const advance = along;
  return point(
    root.x + axis.x * advance - axis.y * cross,
    root.y + axis.y * advance + axis.x * cross,
  );
}

function limbPose(paw, bodyRoot, foot, limb, compact, turning, mode) {
  const { front } = limb;
  const abdominal = front ? 1 : -1;
  const profile = Math.sqrt(Math.max(0,1-turning*turning));
  let root = bodyRoot;
  const reach = length(root, foot);
  if (reach > 43) {
    const toward = direction(root, foot);
    const shoulderGlide = Math.min(front ? 6.4 : 4.8, (reach - 43) * 0.61);
    root = point(
      root.x + toward.x * shoulderGlide,
      root.y + toward.y * shoulderGlide,
    );
  }
  const proximal = direction(foot, root);
  const extra = smooth(34, 55, reach);
  const dorsum = mode === "hang" && front ? -0.5 : 1;
  const wrist = front
    ? point(
        foot.x + lerp(-1.6*profile, proximal.x * 7.8, extra),
        foot.y + lerp(-5.3 * dorsum, proximal.y * 7.8, extra),
      )
    : point(
        foot.x + lerp(-3.8*profile, proximal.x * 9.6 - 1.2*profile, extra),
        foot.y + lerp(-8.8, proximal.y * 9.6, extra),
      );
  const joint = solveJoint(
    root,
    wrist,
    front ? 16 : 19,
    front ? 23 : 18.5,
    abdominal*profile,
  );
  // Resting limbs fold inside the seated/curled outline, with the knee above
  // the pad. Their authored fold blends in only at rest, never during a gait.
  const restingJoint = point(
    lerp(root.x, foot.x, .55) + (front ? -4 : 7),
    Math.min(root.y + 8, foot.y - 7),
  );
  const swing = paw.swing;
  const progress = swing?.kind === "step" ? swing.elapsed / swing.duration : 0;
  const toeCurl = poseEnvelope(progress, 0.03, 0.28, 0.43, 0.82)
    * smooth(0, 3.2, -foot.y - 1) * (front ? 0.56 : 0.43);
  return {
    root,
    knee: mixPoint(joint, restingJoint, compact),
    hock: wrist,
    foot,
    front,
    far: limb.far,
    stance: paw.stance,
    anchor: paw.anchor,
    anchorY: paw.anchorY,
    turnProfile: profile,
    toeCurl,
  };
}

function bodyPoints(p, rig, time, sleep, stretch, sit) {
  const air = rig.mode === "air";
  const hanging = rig.mode === "hang" || rig.mode === "climb";
  const { depart, tuck, reach } = jumpShape(p, rig, rig.airborne?.distance);
  const extension =
    rig.spinePulse * (rig.mode === "ground" ? 1.4 : 0) +
    (air ? depart * 0.8 - tuck * 0.82 + reach * 0.47 : 0);
  const breathing = Math.sin(time * 1.58) * lerp(0.21, 0.65, sleep);
  const pivot = rig.turn ? 1 - smooth(0, 0.67, Math.abs(directionAt(rig).x)) : 0;
  const weight = rig.weight * (1 - 0.68 * pivot);
  const pitch = rig.pitch * (1 - 0.7 * pivot);
  const sink = rig.sink;
  let hips = point(
    -24 - extension * 5 + rig.hipGlide * 2.8 + (air ? reach * 2.5 : 0),
    -36 + sink - pitch * 24 - weight * 2.6 - rig.hipLift * 3.9,
  );
  let shoulder = point(
    23 + extension * 4.5 + rig.shoulderGlide * 4.8 + weight * 0.95,
    -39 + sink * 0.83 + pitch * 23 + weight * 2.4 - rig.shoulderLift * 4.2,
  );
  let head = point(
    37 + extension * 2.6 + rig.shoulderGlide * 1.6 + rig.headCarriage * 4.4,
    -49 + sink * 0.31 + pitch * 9 + rig.headStride * 0.65
      + rig.headCarriage * 7.2 - (air ? depart * 2.9 : 0),
  );
  if (air) {
    hips.y += depart * 3.9 - tuck * 1.8;
    shoulder.y -= depart * 2.3 + tuck * 0.9;
    shoulder.x += reach * 2;
    head.y += reach * 4.4;
  }
  hips = mixPoint(hips, point(-8, -16), sit);
  shoulder = mixPoint(shoulder, point(0, -42), sit);
  head = mixPoint(head, point(3, -58), sit);
  hips = mixPoint(hips, point(-20.4, -16.3 + breathing), sleep);
  shoulder = mixPoint(shoulder, point(13.3, -17.7 + breathing * 0.55), sleep);
  head = mixPoint(head, point(27.5, -12.9), sleep);
  hips.y -= 5.8 * stretch;
  hips.x -= 4.7 * stretch;
  shoulder.x += 8.6 * stretch;
  shoulder.y += 15.8 * stretch;
  head.x += 10.1 * stretch;
  head.y += 18.5 * stretch;
  shoulder.y += 3.8 * rig.idleStretch;
  head.y += 9 * rig.idleStretch;
  const restBreath = rig.restMotion * Math.sin(rig.elapsed * 2.45);
  hips.y += rig.settle * 2.9 - restBreath * 0.44;
  shoulder.y += rig.settle * 2.0 - restBreath * 1.18;
  head.y += rig.settle * 2.2 - restBreath * 0.53 - rig.gaze * 2.5;
  head.x += rig.gaze * 0.65 * (1 - sit);
  shoulder.x += rig.scratchLean * 9;
  shoulder.y += rig.scratchLean * 4.5;
  head.x += rig.scratchLean * 5.5;
  head.y += rig.scratchLean * 5;
  shoulder.x += rig.groomLean * 2.4 - rig.lookAround * 1.3;
  shoulder.y += rig.groomLean * 2.7;
  head.x += rig.groomLean * 6 - rig.lookAround * 4 + rig.sniff * 2.6;
  head.y += rig.groomLean * 8 - rig.lookAround * 2.7 - rig.mouthOpen * 4 + rig.sniff * 4.1;
  const crouch=clamp(p.crouch||0,0,1)*(1-sleep)*(1-sit);
  hips.y += crouch * 7.3;
  shoulder.y += crouch * 10.1;
  head.y += crouch * 11.6;
  head.x += crouch * 3.1;
  head.y+=Math.min(1,p.tug||0)*3;
  if (rig.turn) {
    // At a head-on pivot, the shoulders sit above the lowered pelvis.
    // This preserves the depth of the chest as the projected spine foreshortens.
    const front = pivot * (1 - sleep) * (1 - sit);
    hips.y += front * 6.6;
    shoulder.y -= front * 4.2;
  }
  if (hanging) {
    const climb = p.motion === "climb" ? p.climbT : 0;
    const rise = smooth(0.13, 0.93, climb);
    const ledgeX = Math.abs(p.ledge.x - p.x);
    const ledgeY = p.ledge.y - p.y;
    const ledgeShoulder = point(
      clamp(ledgeX - 16 + climb * 9, 5, 23),
      clamp(ledgeY + 27 - climb * 10, -37, -8),
    );
    const ledgeHips = point(
      ledgeShoulder.x - 16 - climb * 8,
      ledgeShoulder.y + 30,
    );
    const ledgeHead = point(ledgeShoulder.x + 12.2, ledgeShoulder.y - 15.2);
    hips = mixPoint(ledgeHips, hips, rise);
    shoulder = mixPoint(ledgeShoulder, shoulder, rise);
    head = mixPoint(ledgeHead, head, rise);
  }
  let curvature = rig.curvature - tuck * (air ? 0.43 : 0);
  let lumbar = mixPoint(hips, shoulder, 0.37);
  let chest = mixPoint(hips, shoulder, 0.72);
  lumbar.y -= 3.5 + curvature * 7.8;
  chest.y -= 2.7 + curvature * 4.3;
  const transfer = rig.bodyTransfer;
  if (transfer) {
    const t = ease(transfer.elapsed / transfer.duration);
    hips = mixPoint(transfer.from.hips, hips, t);
    shoulder = mixPoint(transfer.from.shoulder, shoulder, t);
    head = mixPoint(transfer.from.head, head, t);
    lumbar = mixPoint(transfer.from.lumbar, lumbar, t);
    chest = mixPoint(transfer.from.chest, chest, t);
    curvature = lerp(transfer.from.curvature, curvature, t);
  }
  return { hips, shoulder, head, lumbar, chest, curvature, extension };
}

function tailPoints(rig, hips, time, sleep, stretch, sit, shoot, crouch) {
  let base = point(hips.x - 8.7, hips.y - 3.4);
  const speed = rig.tailSpeed;
  const swing = smooth(150, 308, speed);
  const tract =
    Math.sin(time * 0.91 - rig.tailFollow * 0.08) * (1 - swing) * 2.4;
  const follow = rig.tailFollow;
  const lift = rig.tailLift;
  let c1 = point(base.x - 23 - swing * 5, base.y + 0.17 * lift + follow * 0.25);
  let c2 = point(
    base.x - 33 - swing * 21,
    base.y - 47 + swing * 55 + lift * 0.49 + follow * 0.54 + tract,
  );
  let tip = point(
    base.x - 17 - swing * 44,
    base.y - 44 + swing * 53 + lift * 0.75 + follow + tract,
  );
  const lowered = smooth(14, 80, speed);
  c1 = mixPoint(c1, point(base.x - 24, base.y - 4 + follow * 0.2), lowered);
  c2 = mixPoint(
    c2,
    point(base.x - 46, base.y + 9 + follow * 0.3 + tract),
    lowered,
  );
  tip = mixPoint(
    tip,
    point(base.x - 52, base.y + 3 + follow * 0.5 + tract),
    lowered,
  );
  const upright = smooth(12, 68, speed) * (1 - smooth(130, 232, speed)) * (1 - crouch);
  c2 = mixPoint(c2, point(base.x - 39, base.y - 36 + follow * 0.48), upright);
  tip = mixPoint(tip, point(base.x - 23 + tract, base.y - 43 + follow * 0.63), upright);
  const curled = Math.max(rig.tailCurl, sleep) * (1 - stretch);
  c1 = mixPoint(c1, point(-55.0, -3.1), curled);
  c2 = mixPoint(c2, point(-2.2, 12.7), curled);
  tip = mixPoint(tip, point(35.0, -4.1), curled);
  const seated = sit * (1 - sleep);
  base = mixPoint(base, point(-20, -17), seated);
  c1 = mixPoint(c1, point(-38, 6), seated);
  c2 = mixPoint(c2, point(35 + follow * 0.3, 12), seated);
  tip = mixPoint(tip, point(24 + follow * 0.55, -2), seated);
  const sway = rig.restMotion * Math.sin(rig.elapsed * 2.15 + 0.6);
  c2.x += sway * 2.6;
  c2.y += sway * (1 - seated) * 1.4;
  tip.x += sway * 4.4 + rig.lookAround * 4.5;
  tip.y -= sway * (2.6 - seated * 0.95) + rig.lookAround * 5.1;
  c1 = mixPoint(c1, point(base.x - 26, base.y + 8.9), shoot);
  c2 = mixPoint(c2, point(base.x - 26 + follow * 0.56, base.y + 40.1), shoot);
  tip = mixPoint(tip, point(base.x - 8 + follow * 0.9, base.y + 37.6), shoot);
  return { base, c1, c2, tip };
}

export function sampleCatPose(p, time = 0, options = {}) {
  const tracked = p.rig?.feet?.every((paw) => Number.isFinite(paw.wx));
  const rig = tracked ? p.rig : createRig(p);
  const sleep = options.sleep ?? rig.sleep;
  const stretch = Math.max(options.stretch ?? rig.stretch, rig.idleStretch);
  const sitBlend = tracked
    ? rig.sitBlend * (1 - sleep) * (1 - stretch)
    : (p.sit || 0) * (1 - sleep) * (1 - stretch);
  if (!tracked) {
    rig.sleep = sleep;
    rig.stretch = stretch;
    rig.sitBlend = sitBlend;
    for (let i = 0; i < LIMBS.length; i++) {
      const goal = footGoal(p, rig, i);
      rig.feet[i].x = (goal.x - p.x) * rig.facing;
      rig.feet[i].y = goal.y - p.y;
      rig.feet[i].anchor = goal.x;
      rig.feet[i].anchorY = goal.y;
    }
  }
  const orientation = directionAt(rig);
  const facing = rig.facing;
  const turnProfile = Math.abs(orientation.x);
  const orientationDepth = orientation.depth;
  const project = (v, width = 0) =>
    point((v.x * orientation.x + width * orientationDepth) * facing, v.y);
  const body = bodyPoints(p, rig, time, sleep, stretch, sitBlend);
  const hips = project(body.hips);
  const shoulder = project(body.shoulder);
  const head = project(body.head);
  const spine = {
    lumbar: project(body.lumbar),
    chest: project(body.chest),
    curvature: body.curvature,
    extension: body.extension,
  };
  const hang =
    (tracked ? rig.ledgeBlend : Number(ledgeMode(rig.mode))) *
    (1 - smooth(0.1, 0.91, p.climbT || 0));
  const feet = LIMBS.map((limb, i) => {
    const paw = rig.feet[i];
    const pivot = limb.front ? body.shoulder : body.hips;
    const foot = tracked
      ? point((paw.wx - p.x) * facing, paw.wy - p.y)
      : point(paw.x, paw.y);
    const delta = (foot.x - project(pivot).x) * 0.13;
    const shift = clamp(
      delta,
      limb.front ? -4.7 : -2.8,
      limb.front ? 5.4 : 3.2,
    );
    const root = project(
      point(
        pivot.x + (limb.front ? -0.6 : -1.3),
        pivot.y + (limb.front ? 4.0 : 2.8) - (limb.far ? 1 : 0),
      ),
      limb.far ? -4.2 : 4.2,
    );
    root.x += shift;
    const compact = clamp(
      Math.max(sleep, sitBlend * (limb.front ? 0.05 : 1)),
      0,
      1,
    );
    return limbPose(paw, root, foot, limb, compact, orientationDepth, rig.mode);
  });
  const tailShape = tailPoints(rig, body.hips, time, sleep, stretch, sitBlend, hang, clamp(p.crouch || 0, 0, 1));
  const tailBase = project(tailShape.base);
  const tailJoint = (value, lag) => point(
    tailBase.x + (value.x - tailShape.base.x) * lerp(orientation.x, rig.tailYaw, lag) * facing,
    value.y,
  );
  const tail = {
    base: tailBase,
    c1: tailJoint(tailShape.c1, 0.25),
    c2: tailJoint(tailShape.c2, 0.55),
    tip: tailJoint(tailShape.tip, 0.76),
  };
  const headAngle = lerp(
    rig.pitch * 0.53 - hang * 0.26 + stretch * 0.12 - rig.gaze * 0.23 +
      rig.scratchLean * 0.11 + rig.groomLean * 0.28 + rig.sniff * 0.13 + rig.headStride * 0.036
      - rig.lookAround * 0.10 - rig.mouthOpen * 0.15,
    0.21,
    sleep,
  );
  const listen = phase =>
    rig.restMotion * Math.max(0, Math.sin(rig.elapsed * 1.78 + phase)) ** 16;
  return {
    hips,
    shoulder,
    head,
    spine,
    feet,
    tail,
    facing,
    turnProfile,
    headProfile: turnProfile * (1 - 0.72 * rig.lookAround),
    headAngle,
    rearEar: listen(0.55) - rig.gaze * 0.38 + rig.lookAround * 0.6,
    frontEar: listen(1.37) + rig.gaze * 0.27 - rig.lookAround * 0.38,
    mouthOpen: rig.mouthOpen,
    stretch,
    sitBlend,
    hangBlend: hang,
  };
}
