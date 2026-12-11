import { clamp } from "./math.js";
import { updateCatMotion, sampleCatPose } from "./cat-motion.js?v=0.6.0";
import {
  drawTorso,
  drawNeck,
  drawHead,
  drawLimb,
  drawTail,
} from "./cat-art.js?v=0.6.0";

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
    sleep,
    time,
  });
  c.restore();
}

// The whole anatomical rig is composited as one white light source.
// A single bloom keeps joints from producing separate glows or visible seams.
let surface,
  surfaceContext,
  surfaceScale = 0;
const bounds = { x: -132, y: -112, w: 270, h: 240 };
export function drawCat(c, p, time, options = {}) {
  const transform = c.getTransform();
  const scale = clamp(Math.ceil(Math.hypot(transform.a, transform.b)), 1, 3);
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
  if (p.grounded || options.sleep > 0.1) {
    c.save();
    c.scale(1, 0.16);
    const pool = c.createRadialGradient(0, 0, 1, 0, 0, 74);
    pool.addColorStop(0, "rgba(250,254,255,.4)");
    pool.addColorStop(0.35, "rgba(227,240,255,.13)");
    pool.addColorStop(1, "rgba(232,242,255,0)");
    c.fillStyle = pool;
    c.fillRect(-75, -75, 150, 150);
    c.restore();
  }
  const alpha = c.globalAlpha;
  c.shadowColor = "rgba(232,244,255,.85)";
  c.shadowBlur = 44 * Math.max(0.7, Math.hypot(transform.a, transform.b));
  c.globalAlpha = alpha * 0.22;
  c.drawImage(surface, bounds.x, bounds.y, bounds.w, bounds.h);
  c.globalAlpha = alpha;
  c.shadowBlur = 6 * Math.max(0.7, Math.hypot(transform.a, transform.b));
  c.drawImage(surface, bounds.x, bounds.y, bounds.w, bounds.h);
  c.restore();
}
