import { clamp, damp, lerp, smooth } from "./math.js";

export const FRAME_STEP = 1 / 120;

export function captureScene(view, state) {
  if (state.mode !== "playing") return null;
  const { player } = state;
  return {
    player,
    width: view.w,
    height: view.h,
    camera: { ...view.camera },
    x: player.x,
    y: player.y,
    riding: player.rig?.riding,
    feet: player.rig?.feet.map(({ wx, wy }) => ({ wx, wy })),
  };
}

export function presentScene(view, state, previous, blend) {
  const { player } = state;
  if (state.mode !== "playing" || !previous || previous.player !== player
    || previous.width !== view.w || previous.height !== view.h) return { view, state };

  const presentation = {
    ...view,
    camera: {
      x: lerp(previous.camera.x, view.camera.x, blend),
      y: lerp(previous.camera.y, view.camera.y, blend),
    },
  };
  // The carrier and its passenger are drawn at the same tick.
  if (previous.riding || player.rig?.riding) return { view: presentation, state };

  const displayed = {
    ...player,
    x: lerp(previous.x, player.x, blend),
    y: lerp(previous.y, player.y, blend),
  };
  if (previous.feet && player.rig?.feet) {
    // Paws interpolate in world coordinates. A planted paw stays in its print
    // while the render position of the torso moves past it.
    displayed.rig = {
      ...player.rig,
      feet: player.rig.feet.map((paw, i) => ({
        ...paw,
        wx: lerp(previous.feet[i].wx, paw.wx, blend),
        wy: lerp(previous.feet[i].wy, paw.wy, blend),
      })),
    };
  }
  return { view: presentation, state: { ...state, player: displayed } };
}

export function followCamera(view, targetX, speed, minX, maxX, dt) {
  const { camera } = view;
  const band = clamp(view.w * 0.025, 15, 44);
  const look = view.lookAhead = damp(view.lookAhead ?? 0, speed * 0.09, 6, dt);
  const gap = targetX + look - camera.x;
  const displacement = gap - clamp(gap, -band, band);
  const target = clamp(camera.x + displacement, minX, maxX);
  const direct = (damp(camera.x, target, 4.5, dt) - camera.x) / dt;
  const inertia = view.cameraInertia ?? 0;
  const sprint = smooth(180, 285, Math.abs(speed));
  const running = view.cameraInertia = damp(inertia, sprint, sprint > inertia ? 9 : 2.6, dt);
  const velocity = view.cameraVelocity ?? 0;
  // Give the running camera a continuous velocity through braking and turns.
  const pace = clamp(direct, -355, 355);
  const eased = lerp(direct, damp(velocity, pace, 18, dt), running);
  const maxChange = lerp(1300, 850, running) * dt;
  const nextVelocity = running === 0 ? direct : velocity + clamp(eased - velocity, -maxChange, maxChange);
  const next = camera.x + nextVelocity * dt;
  camera.x = clamp(next, minX, maxX);
  view.cameraVelocity = next === camera.x ? nextVelocity : 0;
}

export function snapCamera(view, x, y) {
  view.camera.x = x;
  view.camera.y = y;
  view.lookAhead = 0;
  view.cameraInertia = 0;
  view.cameraVelocity = 0;
}

export function respawnShade(remaining) {
  return smooth(0.06, 0.7, remaining);
}

const RESOLUTION_STEPS = [1, 0.84, 0.71];

export class CanvasResolution {
  constructor(canvas) {
    this.canvas = canvas;
    this.level = 0;
    this.slowFor = 0;
    this.stableFor = 0;
    this.scrollDelay = 0;
    this.resizeCooldown = 0;
  }

  resize(width, height, dpr) {
    this.width = width;
    this.height = height;
    this.nativeRatio = Math.min(dpr, 2, Math.sqrt(4_000_000 / Math.max(1, width * height)));
    this.apply();
  }

  apply() {
    const ratio = Math.max(Math.min(0.75, this.nativeRatio), this.nativeRatio * RESOLUTION_STEPS[this.level]);
    const width = Math.round(this.width * ratio), height = Math.round(this.height * ratio);
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  sample(interval, scrolling = false) {
    if (!(interval > 0) || interval > 0.4 || this.nativeRatio <= 0.75) return;
    const time = Math.min(interval, 0.06);
    this.resizeCooldown = Math.max(0, this.resizeCooldown - time);
    this.slowFor = clamp(this.slowFor + (time > 0.027 ? time : -time * 1.7), 0, 1.1);
    this.scrollDelay *= Math.exp(-time / 1.1);
    if (scrolling && time > 0.022) this.scrollDelay += time;
    this.stableFor = interval < 0.019 ? this.stableFor + interval : 0;
    const canLower = this.level < RESOLUTION_STEPS.length - 1 && this.resizeCooldown === 0;
    const lower = canLower && (this.slowFor >= 1.1 || this.scrollDelay >= 0.17);
    const restore = this.stableFor >= 8 && this.level > 0;
    if (!lower && !restore) return;
    this.level += lower ? 1 : -1;
    this.slowFor = 0;
    this.stableFor = 0;
    this.scrollDelay = 0;
    this.resizeCooldown = 2.4;
    this.apply();
  }
}
