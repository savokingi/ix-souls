// Reference art direction: one luminous white silhouette, with no internal markings.
import { clamp, lerp } from "./math.js";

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
    at(hips, -13, 6),
    at(hips, -15, -4),
    at(hips, -10, -14),
    at(hips, 1, -13),
    at(lumbar, 1, -11 + sleep * 2),
    at(chest, -1, -8),
    at(shoulder, 1, -11),
    at(shoulder, 9, -12),
    at(shoulder, 11, -3),
    at(shoulder, 8, 9),
    at(chest, 7, 20 - sleep * 3),
    at(lumbar, 3, 10 - sleep * 3),
    at(hips, 7, 8 - sleep),
    at(hips, 0, 17 - sleep * 4),
    at(hips, -12, 16 - sleep * 3),
    at(hips, -13, 6),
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
  const width = lerp(8, 6, sleep);
  const path = new Path2D();
  path.moveTo(-6, -width);
  path.bezierCurveTo(
    -1.6,
    -width - 1,
    length * 0.44,
    -width + 2.8,
    length - 2,
    -6,
  );
  path.bezierCurveTo(length + 2.5, -4, length + 3, 3, length - 1, 5.2);
  path.bezierCurveTo(length * 0.65, 6.7, length * 0.39, 12 + hang * 1.6, -2, 9);
  path.bezierCurveTo(-8, 6.8, -10, -3, -6, -width);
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

function drawPad(c, foot, lower, far, stance, profile, toeCurl) {
  const width = lerp(0.76, 0.89, profile) * (far ? 0.9 : 1);
  const tilt = stance ? 0 : clamp((lower.x - foot.x) * -0.035 + toeCurl, -0.36, 0.64);
  c.save();
  c.translate(foot.x, foot.y);
  c.rotate(tilt * profile);
  c.scale(width, 1);
  c.beginPath();
  c.moveTo(-3.7, -3.2);
  c.quadraticCurveTo(-0.9, -4.7, 2.3, -3.4);
  c.bezierCurveTo(5.1, -2.9, 5.5, -0.8, 3.8, 0);
  c.quadraticCurveTo(1.7, 1, -2.7, 0.3);
  c.quadraticCurveTo(-4.1, -0.3, -3.7, -3.2);
  c.closePath();
  c.fill();
  c.restore();
}

function taperedLeg(c, nodes, widths, backWidths = widths) {
  const side = (radii, sign) => nodes.map((joint, i) => offsetAlong(
    joint,
    nodes[Math.max(0, i - 1)],
    nodes[Math.min(nodes.length - 1, i + 1)],
    radii[i],
    sign,
  ));
  const a = side(widths, 1);
  const b = side(backWidths, -1);
  const root = nodes[0], toe = nodes.at(-1);
  const rootAxis = unit(root, nodes[1]), toeAxis = unit(nodes.at(-2), toe);
  const pad = 2.8;
  const path = new Path2D();
  path.moveTo(a[0].x, a[0].y);
  roundedChain(path, a);
  path.quadraticCurveTo(toe.x + toeAxis.x * pad, toe.y + toeAxis.y * pad, b.at(-1).x, b.at(-1).y);
  roundedChain(path, b.reverse());
  path.quadraticCurveTo(
    root.x - rootAxis.x * widths[0],
    root.y - rootAxis.y * widths[0],
    a[0].x,
    a[0].y,
  );
  path.closePath();
  c.fillStyle = "#fff";
  c.fill(path);
}

export function drawLimb(
  c,
  {
    root,
    knee,
    foot,
    hock = mixPoint(knee, foot, 0.72),
    front = true,
    far = false,
    stance = true,
    sleep = 0,
    turnProfile = 1,
    toeCurl = 0,
  },
) {
  const ankle = point(foot.x - 1.1 * turnProfile, foot.y - 2.4);
  const bulk = lerp(1, 0.8, sleep) * (far ? 0.88 : 1);
  if (front) {
    // The upper arm disappears into the shoulder. A loaded foreleg reads as
    // one line to the pad, with a gentler bend when the wrist lifts.
    const line = mixPoint(root, hock, 0.42);
    const elbow = mixPoint(line, knee, stance ? 0.1 : 0.32);
    const wrist = mixPoint(hock, mixPoint(root, ankle, 0.78), stance ? 0.43 : 0.13);
    taperedLeg(c, [root, elbow, wrist, ankle], [7.6 * bulk, 4.5 * bulk, 2.9 * bulk, 2.4]);
    drawPad(c, foot, wrist, far, stance, turnProfile, toeCurl);
  } else {
    // The visible rear bend sits at the hock. The thigh covers its knee
    // and tapers into the heel under the belly.
    const tucked = mixPoint(knee, root, 0.32);
    const heel = stance
      ? mixPoint(hock, point(foot.x - 7.4 * turnProfile, foot.y - 11.6), 0.56)
      : hock;
    const calf = mixPoint(tucked, heel, 0.55);
    taperedLeg(c, [root, tucked, calf, heel, ankle],
      [10.7 * bulk, 9.5 * bulk, 4.4 * bulk, 2.9 * bulk, 2.35],
      [10.4 * bulk, 9 * bulk, 4.1 * bulk, 2.75 * bulk, 2.3]);
    drawPad(c, foot, heel, far, stance, turnProfile, toeCurl);
  }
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
  const radius = 1.65 + 2.15 * (1 - t) ** 1.28;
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
  mouthOpen = 0,
}) {
  const t = turnProfile,
    gape = mouthOpen * t,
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
  move(-7.4, 4.8, -10, 4.2);
  bez([-11, 2, -13, 1], [-11.4, -4.4, -11.9, -5.8], [-7.3, -8, -8.3, -8.2]);
  line(
    -8.6 - rearEar * 2.3, -14.9 + rearEar * 1.8,
    -10.7 - rearEar * 2.1, -15.1 + rearEar * 1.8,
  );
  q(
    [-8.9 - rearEar * 2.5, -16.9 + rearEar * 1.8, -11.2 - rearEar * 2.2, -17.1 + rearEar * 1.8],
    [-7.4 - rearEar * 2.1, -16.4 + rearEar * 1.8, -9.9 - rearEar * 2, -16.5 + rearEar * 1.8],
  );
  q([-3.4 - rearEar, -14.4 + rearEar, -5.6 - rearEar, -14.3 + rearEar], [-1.5, -10.5, -3.4, -10]);
  q([1.5, -11.3, 0, -12.1], [4.1, -9.2, 4, -10.1]);
  line(
    8.6 + frontEar * 2.6, -14.7 + frontEar * 1.8,
    9.9 + frontEar * 2.1, -14.9 + frontEar * 2,
  );
  q(
    [9.5 + frontEar * 2.8, -16 + frontEar * 1.8, 11.1 + frontEar * 2.3, -16.5 + frontEar * 2.1],
    [9.9 + frontEar * 2.6, -14.8 + frontEar * 1.8, 11.1 + frontEar * 2, -15.3 + frontEar * 2],
  );
  q([10.1 + frontEar, -10 + frontEar, 11.1 + frontEar, -10.1 + frontEar], [8.5, -6, 8.8, -6.2]);
  q([9, -3.7, 12.1, -1.6], [10.4, -1.8, 11.2, 2.6]);
  q([11.2, -1.05, 11.3, 3.6], [12.4, -0.6, 9.7, 4.1]);
  q([13.15, 0.6, 8.4, 6.8], [11.5, 2.85, 4.5, 7.5]);
  q([10 - gape * 6.6, 4.2 - gape * 2.2, 2.5, 8.35], [10.2 - gape, 4.65 + gape * 7.75, 0.4, 8.2]);
  q([9.7 - gape * 0.7, 6.75 + gape * 8.4, -1.8, 8.5], [5.1, 6.9 + gape * 7.4, -4.3, 8]);
  q([-0.5, 8.4 + gape * 3.5, -9.2, 7.4], [-7.4, 4.8, -10, 4.2]);
  path.closePath();
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(0.88, 0.94);
  c.fillStyle = "#fff";
  c.fill(path);
  c.restore();
}
