import { clamp } from "./math.js";
import { updateCatMotion, sampleCatPose } from "./cat-motion.js?v=0.6.4";
import {
  drawTorso,
  drawNeck,
  drawHead,
  drawLimb,
  drawTail,
} from "./cat-art.js?v=0.6.1";

// Physics, animation and rendering each own one job. All anatomical motion is
// evaluated by the same stateful contact planner, including cinematic poses.
export function updateCatRig(p, dt, context = {}) {
  return updateCatMotion(p, dt, context);
}

export function drawCatContour(c, p, time, options = {}) {
  const pose = sampleCatPose(p, time, options);
  const sleep = options.sleep ?? p.rig?.sleep ?? 0,
    stretch = options.stretch ?? p.rig?.stretch ?? 0;
  const hang = pose.hangBlend;
  const art = { ...pose, sleep, stretch, sit: pose.sitBlend, hang, time };
  c.save();
  c.globalAlpha *= options.opacity ?? 1;
  c.translate(p.x, p.y);
  c.scale(pose.facing, 1);
  drawTail(c, { ...pose.tail, time });
  for (const limb of pose.feet)
    if (limb.far)
      drawLimb(c, { ...limb, sleep, sit: pose.sitBlend, hang, time });
  drawTorso(c, art);
  for (const limb of pose.feet)
    if (!limb.far)
      drawLimb(c, { ...limb, sleep, sit: pose.sitBlend, hang, time });
  drawNeck(c, art);
  drawHead(c, {
    x: pose.head.x,
    y: pose.head.y,
    angle: pose.headAngle,
    turnProfile: pose.turnProfile,
    rearEar: pose.rearEar,
    frontEar: pose.frontEar,
  });
  c.restore();
}

// The whole anatomical rig is composited as one white light source.
// A single bloom keeps joints from producing separate glows or visible seams.
let surface,
  surfaceContext,
  surfaceScale = 0;
const bounds = { x: -132, y: -112, w: 270, h: 240 };

function lightColor(tint, amount, alpha) {
  const channels = [0, 1, 2].map((i) =>
    Math.round(255 + (tint[i] - 255) * amount),
  );
  return `rgba(${channels},${alpha})`;
}

function drawGroundLight(c, p, tint) {
  c.save();
  c.scale(1, 0.14);
  const pool = c.createRadialGradient(0, 0, 1, 0, 0, 69);
  pool.addColorStop(0, lightColor(tint, 0.38, 0.32));
  pool.addColorStop(0.42, lightColor(tint, 0.76, 0.14));
  pool.addColorStop(1, lightColor(tint, 0.76, 0));
  c.fillStyle = pool;
  c.fillRect(-69, -69, 138, 138);
  c.restore();

  const contacts = p.rig?.feet?.filter((paw) =>
    paw.stance && Math.abs(paw.wy - p.y) < 4,
  );
  if (!contacts?.length) return;
  c.save();
  c.scale(1, 0.15);
  for (const paw of contacts) {
    const x = paw.wx - p.x;
    const pool = c.createRadialGradient(x, 4, 0, x, 4, 15);
    pool.addColorStop(0, lightColor(tint, 0.42, 0.30));
    pool.addColorStop(1, lightColor(tint, 0.7, 0));
    c.fillStyle = pool;
    c.fillRect(x - 15, -11, 30, 30);
  }
  c.restore();
}

export function drawCat(c, p, time, options = {}) {
  const transform = c.getTransform();
  const pixelScale = Math.hypot(transform.a, transform.b);
  const scale = clamp(Math.ceil(pixelScale), 1, 3);
  if (!surface || surfaceScale !== scale) {
    surface =
      typeof OffscreenCanvas === "function"
        ? new OffscreenCanvas(bounds.w * scale, bounds.h * scale)
        : Object.assign(document.createElement("canvas"), {
            width: bounds.w * scale,
            height: bounds.h * scale,
          });
    surfaceContext = surface.getContext("2d");
    surfaceScale = scale;
  }
  const s = surfaceContext;
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.clearRect(0, 0, surface.width, surface.height);
  s.setTransform(
    scale,
    0,
    0,
    scale,
    (-bounds.x - p.x) * scale,
    (-bounds.y - p.y) * scale,
  );
  drawCatContour(s, p, time, { ...options, opacity: 1 });
  c.save();
  c.translate(p.x, p.y);
  c.globalAlpha *= options.opacity ?? 1;
  const tint = options.light ?? [209, 233, 255];
  if (p.grounded || options.sleep > 0.1) drawGroundLight(c, p, tint);
  const alpha = c.globalAlpha;
  c.shadowColor = lightColor(tint, 0.78, 0.88);
  c.shadowBlur = 39 * Math.max(0.7, pixelScale);
  c.globalAlpha = alpha * 0.3;
  c.drawImage(surface, bounds.x, bounds.y, bounds.w, bounds.h);
  c.globalAlpha = alpha;
  c.shadowColor = lightColor(tint, 0.27, 0.84);
  c.shadowBlur = 6 * Math.max(0.7, pixelScale);
  c.drawImage(surface, bounds.x, bounds.y, bounds.w, bounds.h);
  c.restore();
}
