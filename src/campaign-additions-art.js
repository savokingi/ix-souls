import { mixColor, random } from "./math.js";

const TAU = Math.PI * 2;
const PARALLAX = [0.09, 0.19, 0.33, 0.50, 0.69, 0.93];
const DEPTH = [0.13, 0.30, 0.48, 0.66, 0.83, 0.96];
const color = (channels, alpha) => `rgba(${channels.map(Math.round)},${alpha})`;

function path(c, ink, ...points) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = ink;
  c.fill();
}

function stroke(c, ink, width, ...points) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.strokeStyle = ink;
  c.lineWidth = width;
  c.stroke();
}

function paint(c, ink, x, y, w, h) {
  c.fillStyle = ink;
  c.fillRect(x, y, w, h);
}

function dot(c, ink, x, y, radius) {
  c.beginPath();
  c.arc(x, y, radius, 0, TAU);
  c.fillStyle = ink;
  c.fill();
}

function columns(width, scroll, step, offset, salt, draw) {
  const edge = Math.floor((scroll - offset) / step);
  const end = Math.ceil((scroll + width - offset) / step);
  for (let i = edge - 1; i <= end; i++) {
    draw(i * step + offset - scroll, random(i * 7187 + salt), i);
  }
}

function grade(p, depth) {
  const base = DEPTH[depth];
  return {
    face: mixColor(p.far, p.near, base),
    shadow: mixColor(p.far, p.near, Math.min(1, base + 0.16)),
    rim: mixColor(p.far, p.air, Math.max(0.06, 0.30 - base * 0.16)),
    clear: color(p.air, 0),
    lamp: color(p.air, 0.56),
    glow: color(p.air, 0.19),
  };
}

function slope(c, w, h, scroll, y, span, rise, phase, ink, lower) {
  const first = Math.floor(scroll / span);
  const height = (n) => y - rise * (0.50 + Math.sin(n * 1.81 + phase) * 0.29
    + Math.sin(n * 0.77 - phase) * 0.21);
  const start = first * span - scroll;
  let previous = height(first);
  c.beginPath();
  c.moveTo(start, previous);
  let x = start;
  for (let n = first + 1; x < w + span; n++) {
    const next = height(n);
    c.bezierCurveTo(x + span * 0.36, previous + rise * 0.13,
      x + span * 0.60, next - rise * 0.21, x + span, next);
    previous = next;
    x += span;
  }
  c.lineTo(x, h);
  c.lineTo(start, h);
  c.closePath();
  const wash = c.createLinearGradient(0, y - rise, 0, h);
  wash.addColorStop(0, ink);
  wash.addColorStop(1, lower);
  c.fillStyle = wash;
  c.fill();
}

function mill(c, x, foot, scale, angle, ink, detail) {
  c.save();
  c.translate(x, foot);
  c.scale(scale, scale);
  path(c, ink.face, -64, 18, -38, -139, -28, -181, 27, -181, 38, -133, 60, 18);
  path(c, ink.shadow, 16, -175, 27, -181, 38, -133, 60, 18, 30, 18);
  path(c, ink.shadow, -48, -170, -40, -181, -27, -190, -25, -198, 11, -217,
    29, -194, 47, -176, 34, -167);
  stroke(c, ink.rim, 1.4, -48, -171, -32, -185, 11, -216);
  if (detail) {
    path(c, ink.shadow, -16, 16, -16, -20, -8, -31, 5, -31, 11, -20, 11, 16);
    paint(c, ink.shadow, -14, -110, 13, 32);
    paint(c, ink.lamp, -12, -107, 5, 11);
    stroke(c, ink.rim, 1.6, -45, -84, 37, -84);
  }
  c.translate(0, -180);
  c.rotate(angle);
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    stroke(c, ink.shadow, 4.5, 0, 0, 0, -149);
    path(c, i % 2 === 0 && detail ? ink.face : ink.shadow,
      1, -31, 2, -143, 23, -137, 27, -67, 20, -39);
    if (detail) {
      stroke(c, ink.rim, 1.6, 3, -142, 23, -137, 26, -68, 20, -40);
      for (let y = -124; y <= -55; y += 23) stroke(c, ink.shadow, 1.3, 0, y, 24, y + 3);
    }
  }
  dot(c, ink.shadow, 0, 0, 10.5);
  dot(c, ink.rim, 0, 0, 3.2);
  c.restore();
}

function grain(c, x, y, height, breeze, ink, heads) {
  for (let i = -2; i <= 2; i++) {
    const bend = breeze * height * 0.24 + i * 0.13 * height;
    const length = height * (1 - 0.12 * Math.abs(i));
    c.beginPath();
    c.moveTo(x + 4 * i - 2, y + 13);
    c.quadraticCurveTo(x + bend * 0.3, y - length * 0.52, x + bend, y - length);
    c.quadraticCurveTo(x + bend * 0.61, y - length * 0.24, x + 4 * i + 2, y + 13);
    c.fillStyle = ink.face;
    c.fill();
    if (heads && i % 2 === 0) {
      path(c, ink.rim, x + bend - 3, y - length + 8, x + bend - 1, y - length - 9,
        x + bend + 4, y - length - 13, x + bend + 4, y - length + 4);
    }
  }
}

function windmills(c, view, p, depth, scroll, lift, salt, time) {
  const { w, h } = view;
  const ink = grade(p, depth);
  if (depth === 0) {
    slope(c, w, h + 300, scroll, 480 + lift, 309, 164, 0.5,
      mixColor(p.far, p.air, 0.33), ink.face);
  } else if (depth === 1) {
    columns(w, scroll, 707, 172, salt, (x, r) => {
      mill(c, x + (r() - 0.5) * 116, 473 + lift, 0.60 + r() * 0.22,
        r() * TAU + time * (0.068 + r() * 0.022), ink, false);
    });
    slope(c, w, h + 300, scroll, 470 + lift, 341, 91, 2.3, ink.face, ink.shadow);
  } else if (depth === 2) {
    slope(c, w, h + 300, scroll, 558 + lift, 367, 140, 3.8, ink.face, ink.shadow);
  } else if (depth === 3) {
    columns(w, scroll, 970, 500, salt + 269, (x, r) => {
      const sway = r() - 0.5;
      const foot = 572 + lift + sway * 54;
      const center = x + sway * 96;
      c.beginPath();
      c.moveTo(center - 229, h + 300);
      c.bezierCurveTo(center - 173, foot + 72, center - 81, foot + 9, center - 27, foot + 5);
      c.bezierCurveTo(center + 52, foot - 4, center + 112, foot + 41, center + 253, h + 300);
      c.closePath();
      const shade = c.createLinearGradient(0, foot, 0, h + 300);
      shade.addColorStop(0, ink.face);
      shade.addColorStop(1, ink.shadow);
      c.fillStyle = shade;
      c.fill();
      mill(c, center, foot, 0.98 + r() * 0.29, r() * TAU + time * 0.09, ink, true);
    });
  } else if (depth === 4) {
    slope(c, w, h + 300, scroll, 744 + lift, 277, 120, 4.4, ink.face, ink.shadow);
    columns(w, scroll, 283, 54, salt + 691, (x, r) => {
      const y = 663 + lift + r() * 37;
      const sway = time * 0.9 + r() * TAU;
      grain(c, x + r() * 61, y, 27 + r() * 29, Math.sin(sway), ink, false);
    });
  } else {
    columns(w, scroll, 417, 85, salt + 919, (x, r) => {
      const base = h - 10 + lift * 0.19;
      const center = x + r() * 104;
      const sway = Math.sin(time * 1.10 + r() * TAU) * 1.1;
      path(c, ink.shadow, center - 106, h + 25, center - 57, base + 1,
        center - 7, base - 4, center + 51, base + 6, center + 98, h + 25);
      grain(c, center - 23, base + 7, 29 + r() * 33, sway, ink, false);
      grain(c, center + 20, base + 9, 28 + r() * 46, sway, ink, true);
    });
  }
}

function arch(c, ink, x, foot, width, height) {
  c.beginPath();
  c.moveTo(x, foot);
  c.lineTo(x, foot - height + width * 0.42);
  c.quadraticCurveTo(x, foot - height, x + width * 0.5, foot - height);
  c.quadraticCurveTo(x + width, foot - height, x + width, foot - height + width * 0.42);
  c.lineTo(x + width, foot);
  c.closePath();
  c.fillStyle = ink;
  c.fill();
}

function workshop(c, x, foot, w, h, ink, detail, reverse) {
  c.save();
  c.translate(x, foot);
  if (reverse) c.scale(-1, 1);
  const left = -w * 0.49;
  const right = w * 0.49;
  const eave = -h * 0.63;
  const crest = -h;
  const ridge = left + w * 0.37;
  const lanternRoof = right - w * 0.25;
  const chimney = left + w * 0.15;
  paint(c, ink.shadow, chimney, eave - h * 0.32, w * 0.05, h * 0.27);
  paint(c, ink.rim, chimney - 2, eave - h * 0.32, w * 0.05 + 4, 2);
  path(c, ink.face, left, 16, left, eave, ridge, crest, right - w * 0.17, eave - 18,
    right, eave + 27, right, 16);
  path(c, ink.shadow, right - w * 0.18, eave - 18, right, eave + 27, right, 16,
    right - w * 0.18, 16);
  path(c, ink.shadow, left - 21, eave + 9, left + w * 0.08, eave - 25,
    ridge, crest - 4, lanternRoof, eave - 31, right + 26, eave + 24, right + 9, eave + 24,
    lanternRoof - 3, eave - 20, ridge, crest + 12, left + w * 0.11, eave - 13, left - 10, eave + 10);
  if (detail) {
    stroke(c, ink.rim, 1.4, left - 18, eave + 7, left + w * 0.08, eave - 25, ridge, crest - 4);
    paint(c, ink.shadow, left + w * 0.11, eave + 24, w * 0.70, 5);
    for (let i = 1; i <= 4; i++) {
      const xx = left + w * (0.06 + i * 0.148);
      const bay = w * 0.104;
      arch(c, ink.shadow, xx, eave + h * 0.51, bay, h * 0.30);
      if (i === 2 || i === 4) arch(c, ink.glow, xx + 4, eave + h * 0.48, bay - 8, h * 0.24);
      paint(c, ink.shadow, xx + bay + w * 0.019, eave + 27, 4.8, -eave - 13);
    }
    const width = w * 0.12;
    arch(c, ink.shadow, ridge - width / 2, eave - 1, width, h * 0.22);
    arch(c, ink.glow, ridge - width / 2 + 5, eave - 5, width - 10, h * 0.18);
    arch(c, ink.glow, ridge - width * 0.10, eave - 6, width * 0.36, h * 0.14);
    stroke(c, ink.shadow, 4, ridge, eave - 2, ridge, eave - h * 0.18);
    stroke(c, ink.shadow, 3, ridge - width / 2, eave - 17, ridge + width / 2, eave - 17);
  } else {
    paint(c, ink.shadow, right - w * 0.24, eave - h * 0.36, w * 0.071, h * 0.35);
  }
  c.restore();
}

function paperLight(c, x, y, width, string, lean, ink, glowing, tall = false) {
  c.save();
  c.translate(x, y);
  c.rotate(lean);
  stroke(c, ink.shadow, 1.3, 0, 0, 0, string);
  c.translate(0, string);
  if (glowing) {
    const halo = c.createRadialGradient(0, 0, 3, 0, 0, width * 2.7);
    halo.addColorStop(0, ink.glow);
    halo.addColorStop(1, ink.clear);
    dot(c, halo, 0, 0, width * 2.7);
  }
  if (tall) {
    const height = width * 1.06;
    c.beginPath();
    c.moveTo(-width * .53, -height);
    c.lineTo(width * .53, -height);
    c.quadraticCurveTo(width * 1.33, 0, width * .61, height);
    c.lineTo(-width * .61, height);
    c.quadraticCurveTo(-width * 1.33, 0, -width * .53, -height);
    c.closePath();
    c.fillStyle = ink.face;
    c.fill();
    c.save(); c.clip();
    const paper = c.createLinearGradient(-width, -height, width, height);
    paper.addColorStop(0, glowing ? ink.lamp : ink.glow);
    paper.addColorStop(1, ink.glow);
    paint(c, paper, -width, -height, width * 2, height * 2);
    stroke(c, ink.shadow, 1.15, -width, -height * .38, width, -height * .38);
    stroke(c, ink.shadow, 1.15, -width, height * .38, width, height * .38);
    c.restore();
    stroke(c, ink.shadow, 3, -width * .58, -height, width * .58, -height);
    stroke(c, ink.shadow, 3, -width * .65, height, width * .65, height);
  } else {
    c.beginPath();
    c.ellipse(0, 0, width, width * .79, 0, 0, TAU);
    c.fillStyle = ink.face;
    c.fill();
    c.beginPath();
    c.ellipse(0, 0, width - 2, width * .67, 0, 0, TAU);
    c.fillStyle = glowing ? ink.lamp : ink.glow;
    c.fill();
    stroke(c, ink.shadow, 1, -width * .93, 1, width * .93, 1);
  }
  c.restore();
}

function timberWalk(c, x, y, span, ink) {
  path(c, ink.shadow, x - 13, y, x + span + 21, y + 6,
    x + span + 11, y + 25, x - 7, y + 23);
  stroke(c, ink.rim, 1.5, x - 7, y + 1, x + span + 13, y + 8);
  for (const foot of [x + 25, x + span - 31]) {
    paint(c, ink.shadow, foot, y + 22, 12, 144);
    stroke(c, ink.shadow, 5.2, foot + 5, y + 76, foot + 41, y + 22);
  }
}

function lanternworks(c, view, p, depth, scroll, lift, salt, time) {
  const { w, h } = view;
  const ink = grade(p, depth);
  if (depth === 0) {
    slope(c, w, h + 300, scroll, 480 + lift, 478, 116, 2.2,
      mixColor(p.far, p.air, 0.24), ink.face);
  } else if (depth === 1) {
    columns(w, scroll, 493, 203, salt + 125, (x, r, i) => {
      workshop(c, x + (r() - 0.5) * 61, 521 + lift, 339 + r() * 130, 123 + r() * 74, ink, false, i % 2);
    });
    slope(c, w, h + 300, scroll, 551 + lift, 323, 55, 1.4, ink.face, ink.shadow);
  } else if (depth === 2) {
    columns(w, scroll, 920, 428, salt + 541, (x, r, i) => {
      const foot = 579 + lift + (r() - 0.5) * 30;
      workshop(c, x + 199, foot + 7, 359, 176 + r() * 56, ink, false, (i + 1) % 2);
      workshop(c, x - 77, foot, 450 + r() * 83, 264 + r() * 61, ink, true, i % 2);
      timberWalk(c, x - 289, foot - 4, 572, ink);
    });
  } else if (depth === 3) {
    columns(w, scroll, 1024, 303, salt + 832, (x, r) => {
      const y = 278 + lift + r() * 64;
      const span = 476 + r() * 124;
      const postBase = Math.max(714 + lift, h + 24);
      stroke(c, ink.face, 7, x - 5, y - 61, x - 5, postBase);
      stroke(c, ink.face, 7, x + span + 4, y - 46, x + span + 4, postBase - 19);
      stroke(c, ink.rim, 2, x - 13, y - 54, x + 7, y - 54);
      stroke(c, ink.rim, 2, x + span - 8, y - 39, x + span + 13, y - 39);
      const start = y - 52, sag = y + 51, end = y - 37;
      const cableY = (f) => start * (1-f)**2 + 2*sag*f*(1-f) + end*f*f;
      c.beginPath();
      c.moveTo(x, start);
      c.quadraticCurveTo(x + span * .5, sag, x + span, end);
      c.strokeStyle = ink.shadow;
      c.lineWidth = 1.45;
      c.stroke();
      paperLight(c, x + span * .31, cableY(.31), 19 + r() * 6, 43,
        Math.sin(time * .64 + r() * TAU) * .095, ink, true, true);
      paperLight(c, x + span * .68, cableY(.68), 12 + r() * 5, 35,
        Math.sin(time * .51 + r() * TAU) * .078, ink, r() > .53);
      if (r() > .66) paperLight(c, x + span * .83, cableY(.83), 10 + r() * 3, 20,
        Math.sin(time * .57 + r() * TAU) * .09, ink, false, true);
    });
  } else if (depth === 4) {
    columns(w, scroll, 711, 129, salt + 261, (x, r) => {
      const y = 671 + lift + r() * 78;
      const span = 211 + r() * 118;
      path(c, ink.face, x - 31, y + 31, x + span * 0.20, y - 13, x + span,
        y + 2, x + span + 45, y + 34, x + span + 18, y + 40);
      paint(c, ink.shadow, x + 31, y + 34, 8, Math.max(98, h + 50 - y));
      paint(c, ink.shadow, x + span - 13, y + 34, 8, Math.max(98, h + 50 - y));
    });
  } else {
    columns(w, scroll, 647, 240, salt + 684, (x, r) => {
      const y = h - 2 + lift * 0.19;
      const span = 95 + r() * 96;
      path(c, ink.shadow, x - 9, h + 13, x + span * 0.17, y - 11, x + span * 0.45, y - 21,
        x + span, y - 3, x + span + 16, h + 13);
      if (r() > 0.48) stroke(c, ink.face, 3, x, y - 1, x + span * 0.44, y - 24, x + span, y - 7);
    });
  }
}

export function drawAddedLocationLayer(c, view, p, region, depth, seed, reduced) {
  const distance = PARALLAX[depth];
  const scroll = view.camera.x * distance;
  const lift = -view.camera.y * distance;
  const time = reduced ? 0 : view.time;
  if (region === "mills") windmills(c, view, p, depth, scroll, lift, seed, time);
  if (region === "lanternworks") lanternworks(c, view, p, depth, scroll, lift, seed, time);
}
