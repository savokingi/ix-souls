// Reference art direction: one luminous white silhouette, with no internal markings.
import { lerp } from "./math.js";

const point = (x, y) => ({ x, y });
const mixPoint = (a, b, t) => point(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
const unit = (a, b) => {
  const x = b.x - a.x;
  const y = b.y - a.y;
  const d = Math.hypot(x, y) || 1;
  return point(x / d, y / d);
};

export function drawTorso(
  c,
  { hips, shoulder, spine, sit = 0, sleep = 0, hang = 0, turnProfile = 1 },
) {
  const lumbar = spine?.lumbar || mixPoint(hips, shoulder, 0.37);
  const chest = spine?.chest || mixPoint(hips, shoulder, 0.72);
  const at = (p, x, y) => point(p.x + x, p.y + y);
  // An authored outer contour, deformed by the skeleton. The haunch, rib cage
  // and tucked abdomen have different volumes; this is not a thick spine tube.
  const side = [
    at(hips, -14, 7),
    at(hips, -16, -5),
    at(hips, -10, -14),
    at(hips, 2, -13),
    at(lumbar, 2, -8 + sleep * 2),
    at(chest, -1, -6),
    at(shoulder, 0, -9),
    at(shoulder, 8, -12),
    at(shoulder, 10, -3),
    at(shoulder, 7, 8),
    at(chest, 6, 22 - sleep * 5),
    at(lumbar, 3, 18 - sleep * 6),
    at(hips, 8, 15 - sleep * 4),
    at(hips, 2, 18 - sleep * 6),
    at(hips, -14, 17 - sleep * 5),
    at(hips, -14, 7),
  ];
  const seated = [
    at(hips, -16, 5),
    at(hips, -19, -6),
    at(shoulder, -19, 9),
    at(shoulder, -9, -1),
    at(shoulder, -7, -5),
    at(shoulder, -7, -10),
    at(shoulder, -5, -11),
    at(shoulder, 8, -13),
    at(shoulder, 10, -2),
    at(shoulder, 11, 10),
    at(shoulder, 13, 22),
    at(hips, 25, 15),
    at(hips, 10, 16),
    at(hips, -2, 19),
    at(hips, -18, 19),
    at(hips, -16, 5),
  ];
  const center = (hips.x + shoulder.x) * 0.5;
  const frontal = [
    point(center - 13, hips.y + 4),
    point(center - 16, hips.y - 5),
    point(center - 13, shoulder.y - 9),
    point(center - 7, shoulder.y - 10),
    point(center - 5, shoulder.y - 12),
    point(center + 5, shoulder.y - 12),
    point(center + 7, shoulder.y - 10),
    point(center + 13, shoulder.y - 9),
    point(center + 16, hips.y - 5),
    point(center + 13, hips.y + 4),
    point(center + 11, hips.y + 12),
    point(center + 6, hips.y + 14),
    point(center, hips.y + 13),
    point(center - 7, hips.y + 14),
    point(center - 13, hips.y + 10),
    point(center - 13, hips.y + 4),
  ];
  const headOn = (1 - turnProfile) ** 3 * (1 - sit) * (1 - sleep);
  const axis = unit(hips, shoulder),
    normal = point(-axis.y, axis.x);
  const along = (origin, a, n) =>
    point(
      origin.x + axis.x * a + normal.x * n,
      origin.y + axis.y * a + normal.y * n,
    );
  const climbing = [
    along(hips, -12, 3),
    along(hips, -16, -6),
    along(hips, -7, -13),
    along(hips, 1, -12),
    along(lumbar, 1, -10),
    along(chest, -1, -10),
    along(shoulder, 0, -10),
    along(shoulder, 8, -9),
    along(shoulder, 10, 2),
    along(shoulder, 7, 9),
    along(chest, 2, 12),
    along(lumbar, 1, 7),
    along(hips, 7, 9),
    along(hips, 1, 14),
    along(hips, -10, 11),
    along(hips, -12, 3),
  ];
  const contour = side.map((p, i) =>
    mixPoint(
      mixPoint(mixPoint(p, seated[i], sit), frontal[i], headOn),
      climbing[i],
      hang,
    ),
  );
  const path = new Path2D();
  path.moveTo(contour[0].x, contour[0].y);
  for (let i = 1; i < contour.length; i += 3) {
    const [a, b, d] = contour.slice(i, i + 3);
    path.bezierCurveTo(a.x, a.y, b.x, b.y, d.x, d.y);
  }
  path.closePath();
  c.fillStyle = "#fff";
  c.fill(path);
}

export function drawNeck(c, { shoulder, head, sleep = 0, hang = 0 }) {
  const dx = head.x - shoulder.x;
  const dy = head.y - shoulder.y;
  const length = Math.hypot(dx, dy);
  const width = lerp(7.5, 6, sleep);
  const path = new Path2D();
  path.moveTo(-6, -width);
  path.bezierCurveTo(
    -1.6,
    -width - 1,
    length * 0.46,
    -width + 1,
    length - 2,
    -6,
  );
  path.bezierCurveTo(length + 3, -5, length + 4, 3, length - 1, 6);
  path.bezierCurveTo(length * 0.62, 8, length * 0.38, 10 + hang * 1.6, -2, 8);
  path.bezierCurveTo(-7, 6, -9, -3, -6, -width);
  path.closePath();

  c.save();
  c.translate(shoulder.x, shoulder.y);
  c.rotate(Math.atan2(dy, dx));
  c.fillStyle = "#fff";
  c.fill(path);
  c.restore();
}

function offsetAlong(n, before, after, radius, signed) {
  const direction = unit(before, after);
  return point(
    n.x - direction.y * radius * signed,
    n.y + direction.x * radius * signed,
  );
}

function roundedChain(path, points) {
  for (let i = 1; i < points.length - 1; i++) {
    const mid = mixPoint(points[i], points[i + 1], 0.5);
    path.quadraticCurveTo(points[i].x, points[i].y, mid.x, mid.y);
  }
  const last = points.at(-1);
  path.lineTo(last.x, last.y);
}

function drawHindLeg(c, { root, knee, hock, foot, sleep = 0, far = false, turnProfile=1 }) {
  const u0 = unit(root, knee),
    u1 = unit(knee, hock),
    u2 = unit(hock, foot);
  const n0 = point(-u0.y, u0.x),
    n1 = unit(root, hock),
    n2 = unit(knee, foot);
  const nk = point(-n1.y, n1.x),
    nh = point(-n2.y, n2.x);
  const ankle = point(foot.x - turnProfile, foot.y - 2.8),
    na = point(-u2.y, u2.x);
  const at = (p, u, along, n, across) =>
    point(p.x + u.x * along + n.x * across, p.y + u.y * along + n.y * across);
  const volume = lerp(1, 0.72, sleep),
    outline = new Path2D();
  const start = at(root, u0, 0, n0, 10.5 * volume);
  outline.moveTo(start.x, start.y);
  const curve = (a, b, d) =>
    outline.bezierCurveTo(a.x, a.y, b.x, b.y, d.x, d.y);
  // Broad proximal haunch, a curved calf and a small heel are authored as one
  // contour. The upper leg keeps its mass while the lower joints articulate.
  curve(
    at(root, u0, 8, n0, 13 * volume),
    at(knee, u0, -5, nk, 8.5 * volume),
    at(knee, u0, 0, nk, 7 * volume),
  );
  curve(
    at(knee, u1, 6, nk, 6.5 * volume),
    at(hock, u1, -4, nh, 4.3),
    at(hock, u1, 0, nh, 3.8),
  );
  curve(
    at(hock, u2, 4, nh, 3.8),
    at(ankle, u2, -2, na, 3.3),
    at(ankle, u2, 0, na, 3),
  );
  curve(
    at(ankle, u2, 2.6, na, 3),
    at(ankle, u2, 2.6, na, -3),
    at(ankle, u2, 0, na, -3),
  );
  curve(
    at(ankle, u2, -2, na, -3.2),
    at(hock, u2, 3, nh, -3.6),
    at(hock, u1, 0, nh, -3.7),
  );
  curve(
    at(hock, u1, -5, nh, -4),
    at(knee, u1, 5, nk, -5.7 * volume),
    at(knee, u0, 0, nk, -6.3 * volume),
  );
  curve(
    at(knee, u0, -7, nk, -6.8 * volume),
    at(root, u0, 6, n0, -11 * volume),
    at(root, u0, 0, n0, -10 * volume),
  );
  curve(
    at(root, u0, -5, n0, -8 * volume),
    at(root, u0, -5, n0, 8 * volume),
    start,
  );
  outline.closePath();
  c.fillStyle = "#fff";
  c.fill(outline);
  // The calf remains continuous even at the fully folded airborne pose.
  c.strokeStyle = "#fff";
  c.lineWidth = 6.6;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(knee.x, knee.y);
  c.quadraticCurveTo(hock.x, hock.y, ankle.x, ankle.y);
  c.lineTo(foot.x + 0.5, foot.y - 1.8);
  c.stroke();
  c.beginPath();
  c.arc(hock.x, hock.y, 3.7, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.ellipse(
    foot.x + 0.5,
    foot.y - 1.8,
    far ? 4.3 : 4.7,
    2.6,
    0,
    0,
    Math.PI * 2,
  );
  c.fill();
}

export function drawLimb(
  c,
  {
    root,
    knee,
    foot,
    hock,
    front = true,
    far = false,
    sleep = 0,
    sit = 0,
    hang = 0,
    turnProfile = 1,
  },
) {
  if (!front) {
    drawHindLeg(c, {
      root,
      knee,
      hock: hock || mixPoint(knee, foot, 0.65),
      foot,
      sleep,
      far,
      turnProfile,
    });
    return;
  }
  const rootWidth = lerp(7.8, 5.0, sleep);
  const muscle = mixPoint(root, knee, 0.42);
  const ankle = point(foot.x - 1.8*turnProfile, foot.y - 3.25);
  const lower = hock || mixPoint(knee, ankle, 0.56);
  const nodes = [root, muscle, knee, lower, ankle];
  const bulk = lerp(1, 0.78, sleep);
  const left = [rootWidth, 6.2 * bulk, 5.1 * bulk, 3.6 * bulk, 3.1 * bulk];
  const right = [
    rootWidth * 0.9,
    5.8 * bulk,
    4.7 * bulk,
    3.5 * bulk,
    3.0 * bulk,
  ];
  const side = (widths, sign) =>
    nodes.map((joint, i) =>
      offsetAlong(
        joint,
        nodes[Math.max(0, i - 1)],
        nodes[Math.min(nodes.length - 1, i + 1)],
        widths[i],
        sign,
      ),
    );
  const a = side(left, 1);
  const b = side(right, -1);

  const paw = new Path2D();
  paw.moveTo(a[0].x, a[0].y);
  roundedChain(paw, a);
  const toeDirection = unit(lower, ankle),
    bEnd = b.at(-1);
  paw.quadraticCurveTo(
    ankle.x + toeDirection.x * 2.7,
    ankle.y + toeDirection.y * 2.7,
    bEnd.x,
    bEnd.y,
  );
  roundedChain(paw, b.toReversed());
  const top = unit(root, muscle);
  paw.quadraticCurveTo(
    root.x - top.x * rootWidth * 1.27,
    root.y - top.y * rootWidth * 1.27,
    a[0].x,
    a[0].y,
  );
  paw.closePath();

  c.fillStyle = "#fff";
  c.fill(paw);
  // The rounded pad overlaps the metacarpus. A separately folded sole polygon
  // can cross itself when a paw points backwards or curls over a ledge.
  c.beginPath();
  c.ellipse(
    foot.x + 0.4,
    foot.y - 1.8,
    far ? 4.2 : 4.6,
    2.6,
    0,
    0,
    Math.PI * 2,
  );
  c.fill();
}

function tailPoint(base, c1, c2, tip, t) {
  const a = 1 - t;
  const a2 = a * a;
  const t2 = t * t;
  const x =
    a2 * a * base.x + 3 * a2 * t * c1.x + 3 * a * t2 * c2.x + t2 * t * tip.x;
  const y =
    a2 * a * base.y + 3 * a2 * t * c1.y + 3 * a * t2 * c2.y + t2 * t * tip.y;
  const tangent = unit(
    point(0, 0),
    point(
      a2 * (c1.x - base.x) + 2 * a * t * (c2.x - c1.x) + t2 * (tip.x - c2.x),
      a2 * (c1.y - base.y) + 2 * a * t * (c2.y - c1.y) + t2 * (tip.y - c2.y),
    ),
  );
  const radius = 2.9 - t * 1.1;
  return { x, y, tangent, radius };
}

function tailBand(samples, bottom, top) {
  const side = (sample, factor) =>
    point(
      sample.x - sample.tangent.y * sample.radius * factor,
      sample.y + sample.tangent.x * sample.radius * factor,
    );
  const a = samples.map((sample) => side(sample, top));
  const b = samples.map((sample) => side(sample, bottom)).reverse();
  const path = new Path2D();
  path.moveTo(a[0].x, a[0].y);
  roundedChain(path, a);
  path.lineTo(b[0].x, b[0].y);
  roundedChain(path, b);
  path.closePath();
  return path;
}

export function drawTail(c, { base, c1, c2, tip }) {
  const samples = [];
  for (let i = 0; i <= 25; i++)
    samples.push(tailPoint(base, c1, c2, tip, i / 25));
  c.fillStyle = "#fff";
  c.fill(tailBand(samples, -1, 1));
  const end = samples.at(-1);
  c.beginPath();
  c.arc(end.x, end.y, end.radius, 0, Math.PI * 2);
  c.fill();
}

export function drawHead(c, {
  x,
  y,
  angle = 0,
  turnProfile = 1,
  rearEar = 0,
  frontEar = 0,
}) {
  const t = turnProfile,
    p = (sx, sy, fx, fy) => point(lerp(fx, sx, t), lerp(fy, sy, t));
  const path = new Path2D();
  const move = (...v) => {
    const a = p(...v);
    path.moveTo(a.x, a.y);
  };
  const line = (...v) => {
    const a = p(...v);
    path.lineTo(a.x, a.y);
  };
  const q = (a, b) => {
    const u = p(...a),
      v = p(...b);
    path.quadraticCurveTo(u.x, u.y, v.x, v.y);
  };
  const bez = (a, b, d) => {
    const u = p(...a),
      v = p(...b),
      w = p(...d);
    path.bezierCurveTo(u.x, u.y, v.x, v.y, w.x, w.y);
  };
  move(-8, 5, -10, 4);
  bez([-12, 1, -13, 0], [-11, -5, -11, -6], [-7, -8, -8, -8]);
  line(
    -8 - rearEar * 2.4, -16 + rearEar * 1.6,
    -10 - rearEar * 2, -16 + rearEar * 1.8,
  );
  q(
    [-4 - rearEar, -15 + rearEar, -6 - rearEar, -15 + rearEar],
    [-1, -10, -3, -10],
  );
  q([2, -11, 0, -12], [5, -9, 4, -10]);
  line(
    9 + frontEar * 2.8, -15 + frontEar * 1.8,
    10 + frontEar * 2.3, -16 + frontEar * 2.1,
  );
  q(
    [10 + frontEar, -10 + frontEar, 11 + frontEar, -10 + frontEar],
    [8.5, -6, 9, -6],
  );
  q([10, -3, 13, 0], [11, -1, 11, 3]);
  line(14, 1, 10, 4);
  q([14, 3, 8, 8], [11, 3.8, 4, 8]);
  q([10, 6, 0, 10], [6, 7, -4, 8]);
  q([0, 10, -9, 8], [-8, 5, -10, 4]);
  path.closePath();
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(0.88, 0.94);
  c.fillStyle = "#fff";
  c.fill(path);
  c.restore();
}
