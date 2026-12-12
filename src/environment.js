import { random } from "./math.js";

const FACTORS = [0.09, 0.18, 0.32, 0.49, 0.68, 0.91];
const CHUNK = 640;
const HEIGHT = 900;
const ZONES = ["canal", "garden", "cave", "observatory", "home", "harbor", "station"];
const HORIZON = [440, 482, 533, 586, 635, 779];
const TILE_BOUNDS = [
  [[276, 510], [270, 507], [271, 559], [550, 900], [529, 706], [689, 850]],
  [[340, 514], [153, 504], [181, 553], [471, 629], [492, 754], [657, 850]],
  [[0, 381], [0, 309], [344, 601], [583, 900], [508, 678], [704, 830]],
  [[235, 510], [287, 552], [335, 603], [300, 629], [628, 900], [697, 845]],
  [[235, 510], [287, 552], [335, 603], [466, 619], [628, 900], [697, 845]],
  [[289, 455], [320, 516], [369, 900], [217, 654], [454, 660], [753, 842]],
  [[277, 509], [312, 551], [364, 620], [322, 641], [501, 834], [767, 836]],
];
const PI = Math.PI;
const CACHE_LIMIT = 72;
const RIDGE_PROFILES = [
  [[0.38, 0.79], [0.51, 0.94], [0.27, 0.81]],
  [[0.54, 0.90], [0.30, 0.67], [0.46, 0.95]],
  [[0.44, 1], [0.33, 0.86], [0.32, 0.92]],
];

function polygon(c, color, ...points) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fill();
}

function line(c, color, width, ...points) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.stroke();
}

function disk(c, color, x, y, rx, ry = rx) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 2 * PI);
  c.fill();
}

function rect(c, color, x, y, w, h) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}

function gradient(c, y, bottom, topColor, bottomColor) {
  const g = c.createLinearGradient(0, y, 0, bottom);
  g.addColorStop(0, topColor);
  g.addColorStop(1, bottomColor);
  return g;
}

function blend(a, b, t) {
  return a.map((n, i) => n + (b[i] - n) * t);
}

function rgb(color, alpha = 1) {
  return `rgba(${color.map(Math.round)},${alpha})`;
}

function paletteProfile(p) {
  // Snap small variations to limit tile churn where palettes blend. Light fixtures
  // have their own warm hue, but take their brightness from the local atmosphere.
  const source = [p.mid, p.far, p.near, p.air ?? p.bottom, p.light ?? p.bottom];
  const colors = source.map((color) => color.map((n) => Math.round(n / 4) * 4));
  return { colors, key: colors.flat().join(",") };
}

function layerColors([mid, far, near, air, light], index) {
  const distance = [0.19, 0.38, 0.57, 0.75, 0.87, 0.97][index];
  const atmosphere = blend(blend(far, mid, 0.58), air, 0.13);
  const body = blend(atmosphere, near, distance);
  const edge = blend(body, air, index < 3 ? 0.24 : 0.20);
  const soft = blend(body, air, index < 3 ? 0.07 : 0.13);
  const dark = blend(body, near, 0.42);
  const water = blend(blend(mid, air, 0.2), near, 0.45);
  return {
    body: rgb(body),
    dark: rgb(dark),
    edge: rgb(edge),
    soft: rgb(soft),
    glass: rgb(blend(edge, air, 0.22), 0.26),
    glaze: rgb(air, 0.12),
    clear: rgb(air, 0),
    rim: rgb(edge, 0.65),
    reflection: rgb(dark, 0.23),
    wash: rgb(water),
    lamp: rgb(blend(blend(light, [211, 142, 64], 0.58), body, 0.38), 0.68),
    halo: rgb(blend(air, [189, 113, 48], 0.46), 0.18),
    crystal: rgb(blend(body, air, 0.52)),
  };
}

function ridge(c, index, tile, ink, base = HORIZON[index], rise = 127) {
  const edge = (n) => base - rise * (0.32 + Math.sin(n * 2.71 + index) * 0.15);
  const r = random((tile + 100) * 2371 + index * 1901);
  c.beginPath();
  c.moveTo(0, edge(tile));
  for (let i = 0; i < 3; i++) {
    const x = i * CHUNK / 3;
    const [low, high] = RIDGE_PROFILES[index][i];
    const top = base - rise * (low + r() * (high - low));
    const next = i === 2 ? edge(tile + 1) : base - rise * (0.21 + r() * 0.42);
    const peak = x + 63 + r() * 76;
    c.bezierCurveTo(x + 31, next + 1, peak - 25, top + 5, peak, top);
    c.bezierCurveTo(peak + 23, top - 6, x + 172, next + 9, x + CHUNK / 3, next);
  }
  c.lineTo(CHUNK, base + 72);
  c.lineTo(0, base + 72);
  c.closePath();
  c.fillStyle = gradient(c, base - rise, base + 70, ink.body, ink.soft);
  c.fill();
}

function water(c, y, r, ink, inkDepth = ink.dark) {
  rect(c, gradient(c, y, HEIGHT, ink.wash, inkDepth), 0, y, CHUNK, HEIGHT - y);
  rect(c, ink.glaze, 0, y + 2, CHUNK, 2);
  for (let i = 0; i < 19; i++) {
    const deep = r() ** 1.65 * (HEIGHT - y);
    const x = r() * CHUNK;
    rect(c, i % 4 === 0 ? ink.glaze : ink.glass, x, y + deep, 16 + r() * (49 + deep * 0.51), 1 + deep / 210);
  }
}

function reeds(c, y, r, ink, scale = 1) {
  for (let i = 0; i < 5; i++) {
    const x = 26 + i * 120 + r() * 49;
    const base = y + r() * 32;
    const h = (19 + r() * 36) * scale;
    c.beginPath();
    for (let j = 0; j < 5; j++) {
      const dx = (j - 2) * 13 * scale;
      c.moveTo(x + j - 7, base + 14);
      c.quadraticCurveTo(x + dx * 0.45, base - h * 0.41, x + dx, base - h * (1 - Math.abs(j - 2) * 0.16));
      c.quadraticCurveTo(x + dx * 0.74, base - h * 0.26, x + j - 3, base + 14);
    }
    c.fillStyle = ink.body;
    c.fill();
  }
}

function archedOpening(c, x, foot, w, h, fill) {
  const spring = foot - h + w * 0.38;
  c.beginPath();
  c.moveTo(x, foot);
  c.lineTo(x, spring);
  c.bezierCurveTo(x, foot - h, x + w, foot - h, x + w, spring);
  c.lineTo(x + w, foot);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

function canalHouse(c, x, y, w, h, r, ink, close) {
  const top = y - h;
  const roof = w * (0.18 + r() * 0.15);
  const center = x + w * (0.37 + r() * 0.21);
  const wallY = top + roof;
  polygon(c, r() < 0.55 ? ink.body : ink.dark, x, y, x, wallY, center, top, x + w, wallY, x + w, y);
  if (close) {
    polygon(c, ink.soft, x + 1, wallY, center, top, center + 3, top + 5, x + 1, wallY + 9);
    rect(c, ink.dark, x + w - w * 0.16, wallY + 1, w * 0.16, y - wallY - 1);
  }
  if (r() < 0.58) rect(c, ink.dark, x + w * 0.68, wallY - roof * 0.78, w * 0.10, roof * 0.81);
  if (!close) return;
  for (let row = 0; row < 2; row++) {
    const yy = wallY + 19 + row * 28;
    if (yy + 15 > y) break;
    for (const fraction of [0.19, 0.39, 0.59]) {
      const xx = x + w * fraction;
      const isLit = r() < (row === 0 ? 0.12 : 0.27);
      archedOpening(c, xx, yy + 13, w * 0.095, 13, isLit ? ink.lamp : ink.dark);
    }
  }
}

function boat(c, x, y, w, ink, cabin = false) {
  disk(c, ink.glass, x + w * 0.45, y + 17, w * 0.58, 4);
  polygon(c, ink.body, x, y - 3, x + w * 0.34, y + 1, x + w, y - 8,
    x + w * 0.88, y + 10, x + w * 0.68, y + 16, x + w * 0.13, y + 13);
  line(c, ink.rim, 1.5, x, y - 3, x + w * 0.34, y + 1, x + w * 0.82, y - 5);
  if (cabin) {
    const cx = x + w * 0.41;
    polygon(c, ink.dark, cx - 26, y, cx - 16, y - 27, cx + 17, y - 27, cx + 27, y - 3);
    rect(c, ink.lamp, cx - 9, y - 19, 11, 6);
    line(c, ink.body, 3, cx + 7, y - 27, cx + 3, y - 94);
    line(c, ink.rim, 1, x + 9, y - 4, cx + 3, y - 90, x + w - 4, y - 9);
  }
}

function canal(c, index, r, tile, ink) {
  const y = HORIZON[index];
  if (index === 0) return ridge(c, index, tile, ink, 448, 140);
  if (index === 1 || index === 2) {
    const close = index === 2;
    const base = close ? 550 : 485;
    const offset = close ? 40 + r() * 25 : 17 + r() * 31;
    for (let x = offset; x < CHUNK - 82;) {
      const w = Math.min(64 + r() * (close ? 65 : 24), CHUNK - x - 12);
      const h = 74 + r() * (close ? 132 : 81);
      canalHouse(c, x, base, w, h, r, ink, close);
      x += w - 4 + r() * (close ? 54 : 26);
    }
    if (!close || tile % 3 !== 2) {
      const width = close ? 37 : 27;
      const x = close ? 421 + r() * 78 : 285 + r() * 96;
      const top = base - (close ? 223 : 192) - r() * 22;
      polygon(c, ink.body, x, base, x, top + 27, x + width * 0.57, top, x + width, top + 29, x + width, base);
      rect(c, ink.dark, x + width * 0.38, top + 44, width * 0.25, 16);
    }
    rect(c, ink.dark, 0, base - 4, CHUNK, 11);
    if (close) rect(c, ink.rim, 0, base - 4, CHUNK, 1.25);
    return;
  }
  if (index === 3) {
    const surface = 553;
    water(c, surface, r, ink);
    const shadow = gradient(c, surface, surface + 91, ink.reflection, ink.clear);
    for (let x = 12; x < CHUNK - 43; x += 83 + r() * 58) {
      const w = 27 + r() * 66;
      rect(c, shadow, x, surface, w, 91);
      if (r() < 0.55) continue;
      for (let i = 0; i < 4; i++)
        rect(c, ink.halo, x + w * 0.5 - r() * 12, surface + 7 + i * 7, 7 + r() * 16, 1);
    }
    return;
  }
  if (index === 4) {
    if (tile % 3) return boat(c, 146 + r() * 243, y + 9, 87 + r() * 38, ink);
    const x = 71 + r() * 35;
    c.beginPath();
    c.moveTo(x, y + 30);
    c.bezierCurveTo(x + 82, y - 54, x + 245, y - 66, x + 334, y + 26);
    c.lineTo(x + 334, y + 67);
    c.bezierCurveTo(x + 233, y - 38, x + 104, y - 20, x, y + 68);
    c.closePath();
    c.fillStyle = ink.dark;
    c.fill();
    c.strokeStyle = ink.rim;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x, y + 15);
    c.bezierCurveTo(x + 82, y - 69, x + 245, y - 81, x + 334, y + 11);
    c.stroke();
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const u = 1 - t;
      const xx = x + 3 * t * u * (u * 82 + t * 245) + t ** 3 * 334;
      const yy = y + 15 * u ** 3 - 3 * t * u * (u * 69 + t * 81) + t ** 3 * 11;
      line(c, ink.body, 3, xx, yy, xx, yy + 16);
    }
    return;
  }
  reeds(c, y - 10, r, ink);
}

function leaf(c, x, y, length, tilt, ink, lit) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-length * 0.30, -length * 0.28, -length * 0.28, -length * 0.74, 0, -length);
  c.bezierCurveTo(length * 0.10, -length * 0.79, length * 0.34, -length * 0.43, 0, 0);
  c.fillStyle = lit ? ink.soft : ink.body;
  c.fill();
  if (lit) line(c, ink.rim, 0.8, 0, -length * 0.09, -length * 0.04, -length * 0.7);
  c.restore();
}

function planting(c, x, y, h, r, ink) {
  for (let j = -2; j <= 2; j++) {
    leaf(c, x + j * 3, y - r() * h * 0.19, h * (0.57 + r() * 0.43), j * 0.49 + r() * 0.12, ink, j === -1);
  }
}

function glasshouse(c, x, y, w, h, ink, close) {
  const top = y - h;
  const spring = top + h * 0.48;
  const crown = x + w * 0.5;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x, spring);
  c.quadraticCurveTo(x + w * 0.08, top + h * 0.15, crown, top);
  c.quadraticCurveTo(x + w * 0.92, top + h * 0.15, x + w, spring);
  c.lineTo(x + w, y);
  c.closePath();
  c.fillStyle = gradient(c, top, y, ink.clear, ink.glass);
  c.fill();
  c.strokeStyle = close ? ink.body : ink.rim;
  c.lineWidth = close ? 7 : 4;
  c.stroke();

  for (const fraction of [0.22, 0.50, 0.78]) {
    const xx = x + w * fraction;
    const shoulder = x + w * (fraction * 0.57 + 0.215);
    c.beginPath();
    c.moveTo(shoulder, top + h * (fraction === 0.5 ? 0.012 : 0.082));
    c.quadraticCurveTo(xx, spring - h * 0.18, xx, spring + 13);
    c.lineTo(xx, y);
    c.strokeStyle = close ? ink.body : ink.rim;
    c.lineWidth = close ? 5 : 2;
    c.stroke();
  }
  line(c, close ? ink.body : ink.rim, close ? 5 : 2, x, spring + 12, x + w, spring + 12);
  rect(c, ink.dark, x - 4, y - 6, w + 8, 12);
  if (close) {
    polygon(c, ink.glaze, x + w * 0.23, spring + 17, crown - 5, spring + 17, crown - 5, y - 8, x + w * 0.34, y - 8);
    line(c, ink.rim, 1.5, x + w * 0.05, spring - 20, x + w * 0.12, spring - 53, x + w * 0.24, spring - 80);
  }
}

function greenhouse(c, index, r, tile, ink) {
  const y = HORIZON[index];
  if (index === 0) return ridge(c, index, tile, ink, 444, 79);
  if (index === 1 || index === 2) {
    const close = index === 2;
    const x = close ? 12 + r() * 43 : 100 + r() * 58;
    const w = close ? 518 + r() * 65 : 373 + r() * 76;
    glasshouse(c, x, y, w, close ? 310 + r() * 33 : 268 + r() * 39, ink, close);
    if (close) for (let i = 0; i < 4; i++) {
      planting(c, x + 79 + i * 131 + r() * 25, y, 25 + r() * 53, r, ink);
    }
    return;
  }
  if (index === 3) ridge(c, 2, tile, ink, y - 10, 31);
  for (let i = 0; i < (index === 5 ? 3 : 4); i++) {
    const x = 20 + i * (index === 5 ? 203 : 158) + r() * 46;
    const base = y + (index === 4 ? 0 : r() * 20);
    const h = (35 + r() * 55) * (index === 5 ? 1.22 : 0.87);
    planting(c, x, base, h, r, ink);
    if (index === 4 && (i + tile) % 3 === 1) {
      line(c, ink.body, 3, x, base, x + 6, base - h * 1.04, x + 13, base - h * 1.15);
      disk(c, ink.soft, x + 14, base - h * 1.15, 5, 3);
    }
  }
  if (index === 4) {
    rect(c, gradient(c, y - 2, y + 111, ink.body, ink.clear), 0, y - 2, CHUNK, 113);
    rect(c, ink.rim, 0, y - 2, CHUNK, 1);
  }
}

function caveCeiling(c, index, r, tile, ink) {
  const depth = index === 0 ? 255 : 152;
  const edge = (n) => depth + 18 * Math.sin(n * 1.93 + index);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, edge(tile));
  for (let i = 0; i < 4; i++) {
    const x = i * 160;
    const tip = depth + 34 + r() * (index === 0 ? 83 : 108);
    const next = i === 3 ? edge(tile + 1) : depth - 16 + r() * 41;
    const point = x + 55 + r() * 58;
    c.quadraticCurveTo(x + 24, depth - 20, point - 22, tip - 67);
    c.lineTo(point - 10, tip - 27);
    c.quadraticCurveTo(point + 3, tip + 13, point + 11, tip - 18);
    c.lineTo(x + 136, next + 10);
    c.quadraticCurveTo(x + 144, next - 5, x + 160, next);
  }
  c.lineTo(CHUNK, 0);
  c.closePath();
  c.fillStyle = gradient(c, 0, depth + 100, ink.dark, ink.body);
  c.fill();
}

function crystals(c, x, y, size, ink, lit) {
  if (lit) {
    const aura = c.createRadialGradient(x, y - size * 0.36, 0, x, y - size * 0.36, size * 1.1);
    aura.addColorStop(0, ink.glass);
    aura.addColorStop(1, ink.clear);
    disk(c, aura, x, y - size * 0.36, size * 1.1);
  }
  polygon(c, ink.dark, x - size * 0.88, y + 12, x - size * 0.67, y + 3,
    x - size * 0.36, y - 7, x + size * 0.40, y - 3, x + size * 0.62, y + 5, x + size * 0.78, y + 13);
  if (lit) rect(c, ink.glass, x - size * 0.61, y + 17, size * 1.19, 2);
  polygon(c, ink.soft, x - size * 0.44, y, x - size * 0.57, y - size * 0.56, x - size * 0.20, y - size * 0.35, x - size * 0.13, y);
  polygon(c, ink.body, x - size * 0.15, y, x - size * 0.12, y - size * 0.79,
    x + size * 0.05, y - size, x + size * 0.30, y - size * 0.72, x + size * 0.19, y);
  polygon(c, lit ? ink.crystal : ink.edge, x - size * 0.12, y - size * 0.79,
    x + size * 0.05, y - size, x + size * 0.14, y - size * 0.68, x - size * 0.01, y);
  polygon(c, ink.edge, x + size * 0.19, y, x + size * 0.35, y - size * 0.37,
    x + size * 0.58, y - size * 0.55, x + size * 0.52, y - size * 0.28, x + size * 0.37, y);
}

function cave(c, index, r, tile, ink) {
  const y = HORIZON[index];
  if (index < 2) return caveCeiling(c, index, r, tile, ink);
  if (index === 2) return ridge(c, index, tile, ink, 531, 150);
  if (index === 3) return water(c, y, r, ink, ink.body);
  const landmarks = 2 + (tile % 3 === 0 ? 1 : 0);
  for (let i = 0; i < landmarks; i++) {
    const x = 56 + i * 207 + r() * 66;
    const size = index === 4 ? 40 + r() * 52 : 30 + r() * 34;
    crystals(c, x, y + r() * 24, size, ink, index === 4 && i === 1);
  }
}

function dome(c, x, y, w, ink) {
  const top = y - w * 0.61;
  const mid = x + w * 0.5;
  c.beginPath();
  c.moveTo(x, y - 16);
  c.bezierCurveTo(x + 1, top, x + w * 0.25, top, mid, top);
  c.bezierCurveTo(x + w * 0.75, top, x + w - 1, top, x + w, y - 16);
  c.closePath();
  c.fillStyle = gradient(c, top, y - 16, ink.soft, ink.body);
  c.fill();
  c.beginPath();
  c.moveTo(mid, top + 1);
  c.bezierCurveTo(mid + w * 0.17, top + 2, mid + w * 0.24, y - 45, mid + w * 0.28, y - 16);
  c.strokeStyle = ink.rim;
  c.lineWidth = 1.7;
  c.stroke();
  polygon(c, ink.dark, x + w * 0.42, top + 3, x + w * 0.46, top + 2,
    x + w * 0.42, y - 18, x + w * 0.36, y - 18);
  rect(c, ink.dark, x + 2, y - 17, w - 4, 46);
  rect(c, ink.rim, x - 4, y - 18, w + 8, 2);
  archedOpening(c, mid - w * 0.19, y + 11, w * 0.05, 14, ink.lamp);
  archedOpening(c, mid + w * 0.14, y + 11, w * 0.05, 14, ink.lamp);
  line(c, ink.body, 3, mid, top, mid, top - 18);
  disk(c, ink.soft, mid, top - 18, 2.5);
}

function armillary(c, x, y, ink) {
  polygon(c, ink.dark, x - 13, y, x - 7, y - 24, x + 8, y - 24, x + 14, y);
  line(c, ink.body, 4.5, x - 19, y - 27, x + 26, y - 102);
  for (const [angle, size] of [[-0.8, 20], [0.16, 40], [0.67, 14]]) {
    c.beginPath();
    c.ellipse(x, y - 67, 42, size, angle, 0, 2 * PI);
    c.strokeStyle = size === 20 ? ink.rim : ink.body;
    c.lineWidth = size === 20 ? 2 : 3.5;
    c.stroke();
  }
  disk(c, ink.soft, x, y - 67, 3);
}

function mountain(c, index, r, tile, ink, home = false) {
  const y = HORIZON[index];
  if (index < 3) return ridge(c, index, tile, ink, y - 12,
    index === 0 ? 179 : index === 1 ? 161 : 151);
  if (index === 3) {
    if (home) {
      for (let i = 0; i < 5; i++) {
        const x = 29 + i * 122 + r() * 50;
        const h = 60 + r() * 42;
        polygon(c, ink.body, x - 28, y, x - 15, y - h * 0.39, x - 20, y - h * 0.39,
          x - 6, y - h * 0.72, x - 11, y - h * 0.71, x, y - h,
          x + 13, y - h * 0.71, x + 8, y - h * 0.71, x + 22, y - h * 0.39,
          x + 17, y - h * 0.39, x + 30, y);
      }
      return;
    }
    const mirrored = tile % 2 !== 0;
    const x = 61 + r() * 62;
    const w = (tile % 3 === 1 ? 163 : 212) + r() * 33;
    c.save();
    if (mirrored) {
      c.translate(CHUNK, 0);
      c.scale(-1, 1);
    }
    const base = y - 58;
    const annex = x + w - 11;
    rect(c, ink.dark, x - 18, base + 4, w + 127, 68);
    rect(c, ink.body, annex, base - 20, 116, 37);
    dome(c, annex + 64, base - 7, 85, ink);
    dome(c, x, base, w, ink);
    armillary(c, 486 + r() * 22, y + 4, ink);
    rect(c, ink.body, 0, y + 3, CHUNK, 17);
    rect(c, ink.rim, 0, y + 3, CHUNK, 1.5);
    c.restore();
    return;
  }
  if (index === 4) {
    rect(c, gradient(c, y, HEIGHT, ink.clear, ink.glass), 0, y, CHUNK, HEIGHT - y);
    return;
  }
  reeds(c, y - 8, r, ink, 0.76);
}

function seaStack(c, x, base, w, h, ink) {
  const top = base - h;
  c.beginPath();
  c.moveTo(x, base);
  c.lineTo(x + w * 0.16, base - h * 0.23);
  c.quadraticCurveTo(x + w * 0.24, top + h * 0.27, x + w * 0.39, top + h * 0.14);
  c.lineTo(x + w * 0.49, top);
  c.lineTo(x + w * 0.57, top + h * 0.035);
  c.quadraticCurveTo(x + w * 0.61, top + h * 0.25, x + w * 0.73, base - h * 0.39);
  c.quadraticCurveTo(x + w * 0.84, base - 9, x + w, base);
  c.closePath();
  c.fillStyle = gradient(c, top, base, ink.body, ink.dark);
  c.fill();
}

function lighthouse(c, x, base, ink) {
  const top = base - 223;
  const lightY = top - 11;
  const glow = c.createRadialGradient(x, lightY, 2, x, lightY, 76);
  glow.addColorStop(0, ink.halo);
  glow.addColorStop(1, ink.clear);
  disk(c, glow, x, lightY, 76);
  const beam = c.createLinearGradient(x, lightY, x + 394, lightY - 49);
  beam.addColorStop(0, ink.halo);
  beam.addColorStop(1, ink.clear);
  polygon(c, beam, x + 7, lightY - 4, x + 401, lightY - 72, x + 401, lightY + 9, x + 7, lightY + 4);
  polygon(c, ink.dark, x - 32, base, x - 18, top, x + 18, top, x + 33, base);
  polygon(c, ink.soft, x - 22, base, x - 12, top, x + 4, top, x + 1, base);
  polygon(c, ink.body, x - 16, top + 42, x + 22, top + 42, x + 25, top + 68, x - 18, top + 68);
  polygon(c, ink.body, x - 22, top + 125, x + 26, top + 125, x + 29, top + 154, x - 25, top + 154);
  rect(c, ink.body, x - 28, top + 1, 56, 6);
  rect(c, ink.lamp, x - 15, top - 26, 30, 26);
  for (const offset of [-15, 0, 14]) rect(c, ink.dark, x + offset, top - 26, 3, 26);
  polygon(c, ink.dark, x - 29, top - 25, x, top - 46, x + 27, top - 25);
  line(c, ink.body, 2.5, x, top - 43, x, top - 55);
}

function harbor(c, index, r, tile, ink) {
  if (index < 2) {
    const base = 417 + index * 28;
    const x = 32 + r() * (index === 0 ? 132 : 83);
    seaStack(c, x, base, 372 + r() * 92, index === 0 ? 75 : 102, ink);
    return;
  }
  if (index === 2) {
    water(c, 429, r, ink);
    const x = 33 + r() * 82;
    seaStack(c, x, 479, 175 + r() * 37, 85 + r() * 15, ink);
    if (tile % 2 === 0) seaStack(c, 399, 501, 148, 48, ink);
    rect(c, ink.glass, x + 13, 482, 150, 2);
    if (tile % 2 === 0) rect(c, ink.glaze, 401, 505, 131, 2);
    return;
  }
  if (index === 3) {
    if (tile === 15) {
      seaStack(c, -56, 621, 390, 105, ink);
      rect(c, ink.body, 57, 535, 145, 17);
      lighthouse(c, 126, 535, ink);
    } else if (tile % 2 === 0) {
      const x = 117 + r() * 42;
      rect(c, ink.dark, x, 531, 248, 66);
      rect(c, ink.body, x - 4, 527, 256, 7);
      line(c, ink.rim, 1.5, x, 513, x + 245, 513);
      for (let dx = 0; dx < 247; dx += 48) rect(c, ink.body, x + dx, 513, 2, 15);
    }
    return;
  }
  if (index === 4) {
    const berth = tile % 2 === 0 ? 31 : 271;
    const y = 588;
    boat(c, berth + 20, y - 6, 161, ink, true);
    const x = tile % 2 === 0 ? 257 : 14;
    polygon(c, ink.dark, x - 8, y, x + 306, y, x + 314, y + 12, x - 3, y + 12);
    rect(c, ink.body, x - 3, y + 12, 317, 6);
    for (let dx = 12; dx <= 280; dx += 89) {
      rect(c, ink.dark, x + dx, y + 16, 10, 50);
      line(c, ink.body, 5, x + dx, y + 62, x + dx + 54, y + 19);
    }
    const net = x + 112;
    line(c, ink.body, 4, net, y + 2, net, y - 55, net + 60, y - 55, net + 60, y + 1);
    polygon(c, ink.glass, net, y - 54, net + 60, y - 54, net + 47, y - 15, net + 31, y - 9, net + 12, y - 14);
    return;
  }
  for (let x = 29; x < CHUNK - 45; x += 148 + r() * 36) {
    const y = 800 + r() * 19;
    line(c, ink.dark, 8, x, y, x - 5, y - 28);
    line(c, ink.rim, 1.5, x - 4, y - 21, x + 19, y - 9, x + 40, y - 13);
  }
}

function clockFace(c, x, y, ink) {
  disk(c, ink.dark, x, y, 27);
  disk(c, ink.edge, x, y, 22);
  for (const angle of [0, PI * 0.5, PI, PI * 1.5]) {
    const dx = Math.sin(angle), dy = Math.cos(angle);
    line(c, ink.body, 2, x + dx * 16, y + dy * 16, x + dx * 19, y + dy * 19);
  }
  line(c, ink.dark, 3, x + 9, y - 11, x, y, x - 10, y - 3);
}

function trainHall(c, x, base, ink) {
  const w = 326;
  const spring = base - 56;
  const peak = spring - 132;
  const crown = x + w * 0.5;
  rect(c, ink.dark, x - 66, base - 101, w + 135, 136);
  for (let i = 0; i < 2; i++) {
    archedOpening(c, x - 50, base + 4 - i * 47, 22, 32, i ? ink.body : ink.lamp);
    archedOpening(c, x + w + 23, base + 4 - i * 47, 22, 32, i ? ink.lamp : ink.body);
  }
  c.beginPath();
  c.moveTo(x, base + 30);
  c.lineTo(x, spring);
  c.bezierCurveTo(x, peak + 24, crown - 57, peak, crown, peak);
  c.bezierCurveTo(crown + 57, peak, x + w, peak + 24, x + w, spring);
  c.lineTo(x + w, base + 30);
  c.closePath();
  c.fillStyle = gradient(c, peak, base, ink.soft, ink.body);
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = ink.dark;
  c.stroke();
  const bays = [x + 23, x + 80, x + 228, x + 285];
  for (const xx of bays) rect(c, ink.dark, xx, spring + 16, 7, 88);
  rect(c, ink.rim, x - 1, spring + 2, w + 2, 2);
  rect(c, ink.dark, x - 5, spring + 5, w + 10, 7);
  clockFace(c, crown, spring - 54, ink);
}

function carriage(c, x, y, w, r, ink) {
  for (const xx of [x + 27, x + w - 27]) disk(c, ink.dark, xx, y + 4, 11);
  rect(c, ink.body, x, y - 58, w, 57);
  c.beginPath();
  c.roundRect(x - 5, y - 64, w + 10, 14, [11, 11, 0, 0]);
  c.fillStyle = ink.dark;
  c.fill();
  for (let xx = x + 13; xx + 30 < x + w; xx += 39) {
    rect(c, r() > 0.64 ? ink.lamp : ink.dark, xx, y - 43, 29, 22);
  }
  rect(c, ink.rim, x + 2, y - 15, w - 4, 1.5);
}

function station(c, index, r, tile, ink) {
  if (index < 2) return ridge(c, index, tile, ink, HORIZON[index], 133);
  if (index === 2) {
    const street = 610;
    for (let x = 21 + r() * 27; x < CHUNK - 100; x += 89 + r() * 62) {
      const w = 73 + r() * 19;
      const top = 408 + r() * 77;
      rect(c, ink.body, x, top, w, street - top);
      polygon(c, ink.body, x - 5, top + 4, x + w * 0.41, top - 23, x + w + 5, top + 4);
      if (r() > 0.54) rect(c, ink.dark, x + w * 0.62, top - 22, 7, 18);
    }
    rect(c, ink.body, 0, 589, CHUNK, street - 589);
    return;
  }
  if (index === 3) {
    if (tile === 17) trainHall(c, 117, 524, ink);
    const top = tile === 17 ? 511 : 465;
    const start = tile === 17 ? 27 : 0;
    const end = tile === 17 ? 615 : CHUNK;
    const span = end - start;
    rect(c, ink.dark, start, top - 13, span, 24);
    rect(c, ink.rim, start, top - 13, span, 1.5);
    for (let x = start + 38; x < end; x += 141) {
      rect(c, ink.body, x - 3, top + 9, 8, 605 - top);
      line(c, ink.body, 4, x, top + 44, x + 37, top + 10);
      disk(c, ink.lamp, x + 39, top + 22, 4, 3);
    }
    rect(c, ink.dark, start, 598, span, 34);
    return;
  }
  if (index === 4) {
    const y = 583;
    const x = tile % 2 === 0 ? 27 : 139;
    rect(c, gradient(c, y + 19, 834, ink.soft, ink.dark), 0, y + 18, CHUNK, 834 - y - 18);
    carriage(c, x, y, 182, r, ink);
    carriage(c, x + 195, y, 212, r, ink);
    for (const bed of [y + 22, y + 72, y + 141]) {
      rect(c, ink.body, 0, bed - 4, CHUNK, 23);
      for (let sleeper = 3; sleeper < CHUNK; sleeper += 30) {
        line(c, ink.dark, 3, sleeper + 5, bed - 4, sleeper, bed + 19);
      }
      rect(c, ink.rim, 0, bed + 1, CHUNK, 1.5);
      rect(c, ink.edge, 0, bed + 14, CHUNK, 2);
    }
    return;
  }
  for (let x = 11; x < CHUNK; x += 63) line(c, ink.dark, 3, x, 789, x + 14, 817);
  rect(c, ink.body, 0, 786, CHUNK, 5);
  rect(c, ink.rim, 0, 786, CHUNK, 1.5);
}

function drawZone(c, zone, index, tile, ink) {
  const r = random((tile + 100) * 3571 + index * 1901 + zone * 9841);
  switch (zone) {
    case 0: return canal(c, index, r, tile, ink);
    case 1: return greenhouse(c, index, r, tile, ink);
    case 2: return cave(c, index, r, tile, ink);
    case 3: return mountain(c, index, r, tile, ink);
    case 4: return mountain(c, index, r, tile, ink, true);
    case 5: return harbor(c, index, r, tile, ink);
    case 6: return station(c, index, r, tile, ink);
  }
}
export class EnvironmentRenderer {
  constructor() {
    this.cache = new Map();
    const r = random(1711);
    this.stars = Array.from({ length: 155 }, () => ({
      x: r() * 2200,
      y: 25 + r() ** 1.2 * 371,
      radius: 0.35 + r() ** 2 * 1.22,
      opacity: 0.19 + r() * 0.47,
      phase: r() * 2 * PI,
    }));
  }

  layer(c, view, index, p, weights) {
    this.drawChunks(c, view, index, p, weights);
  }

  foreground(c, view, p, weights) {
    this.drawChunks(c, view, 5, p, weights);
  }

  drawChunks(c, { camera, h, w }, index, p, weights) {
    const factor = FACTORS[index];
    const left = camera.x * factor;
    const first = Math.floor(left / CHUNK);
    const end = Math.floor((left + w) / CHUNK);
    const baseY = index === 5 ? h - 760 - Math.min(camera.y * 0.18, 12) : -camera.y * factor;
    const initialAlpha = c.globalAlpha;
    let profile;
    let ink;
    c.save();
    for (let zone = 0; zone < ZONES.length; zone++) {
      const alpha = weights[ZONES[zone]];
      if (alpha < 0.006 || !(alpha > 0)) continue;
      profile ??= paletteProfile(p);
      const [top, bottom] = TILE_BOUNDS[zone][index];
      const y = zone === 2 && index < 2 ? Math.min(baseY, 0) : baseY;
      c.globalAlpha = initialAlpha * alpha;
      for (let tile = first; tile <= end; tile++) {
        const key = `${zone}|${index}|${tile}|${profile.key}`;
        let buffer = this.cache.get(key);
        if (!buffer) {
          buffer = document.createElement("canvas");
          buffer.width = CHUNK;
          buffer.height = bottom - top;
          const painting = buffer.getContext("2d");
          painting.translate(0, -top);
          ink ??= layerColors(profile.colors, index);
          drawZone(painting, zone, index, tile, ink);
          if (this.cache.size >= CACHE_LIMIT) this.cache.delete(this.cache.keys().next().value);
        } else {
          this.cache.delete(key);
        }
        this.cache.set(key, buffer);
        c.drawImage(buffer, tile * CHUNK - left, y + top);
      }
    }
    c.restore();
  }
}
