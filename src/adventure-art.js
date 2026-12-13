import { clamp, lerp, random, smooth } from "./math.js";
import { drawCatContour, updateCatRig } from "./cat.js?v=0.6.8";

const defaultPalette = {
  near: [13, 23, 38], far: [43, 61, 77], air: [94, 129, 152], light: [193, 214, 231],
};
const danger = "#d99078";
const dangerGlow = "rgba(204,109,91,.29)";
const palettes = new WeakMap();
const blend = (from, to, amount) => from.map((value, i) => Math.round(lerp(value, to[i], amount)));
const rgb = (color) => `rgb(${color.join(",")})`;
const rgba = (color, opacity) => `rgba(${color.join(",")},${opacity})`;

function materials(p) {
  const cached = palettes.get(p);
  if (cached) return cached;
  const { near, far, air, light } = p;
  const local = blend(far, [59, 61, 69], 0.53);
  const rim = blend(local, blend(air, [136, 136, 143], 0.58), 0.5);
  const warmth = blend([217, 171, 120], rim, 0.26);
  const mist = blend(light, [167, 174, 178], 0.56);
  const palette = {
    ink: rgb(blend(near, [13, 18, 28], 0.48)),
    shade: rgb(blend(near, local, 0.38)),
    stone: rgb(local),
    rim: rgb(rim),
    wood: rgb(blend(local, [105, 85, 72], 0.57)),
    woodDark: rgb(blend(near, [59, 44, 44], 0.55)),
    grain: rgba(warmth, 0.22),
    gold: rgb(warmth),
    glow: rgba(warmth, 0.23),
    kitten: rgb(blend([212, 188, 156], mist, 0.27)),
    warmth,
    mist,
    water: blend(local, air, 0.41),
    leaf: rgb(blend(near, local, 0.54)),
    leafTip: rgb(blend(local, rim, 0.28)),
  };
  palettes.set(p, palette);
  return palette;
}

function stroke(c, color, width, path) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  path(c);
  c.stroke();
}

function shape(c, color, path) {
  c.fillStyle = color;
  c.beginPath();
  path(c);
  c.closePath();
  c.fill();
}

function ellipse(c, x, y, rx, ry, color) {
  shape(c, color, () => c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2));
}

function pool(c, x, y, radius, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  c.fillStyle = g;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function plank(c, m, x, y, w, h, tone = m.wood) {
  const gradient = c.createLinearGradient(0, y, 0, y + h);
  gradient.addColorStop(0, tone);
  gradient.addColorStop(1, m.woodDark);
  c.fillStyle = gradient;
  c.fillRect(x, y, w, h);
  c.fillStyle = m.grain;
  c.fillRect(x + 2, y + 1, w - 4, 1);
  for (let i = 0; i < 3; i++) {
    stroke(c, "rgba(22,20,34,.43)", 0.75, () => {
      const offset = y + h * (0.32 + i * 0.2);
      c.moveTo(x + 3 + i * 2, offset);
      c.bezierCurveTo(x + w * 0.3, offset + 2, x + w * 0.6, offset - 1, x + w - 3, offset);
    });
  }
}

function bolts(c, m, x, y, w) {
  for (const a of [x, x + w]) {
    ellipse(c, a, y, 1.8, 1.8, m.ink);
    ellipse(c, a - 0.3, y - 0.6, 0.8, 0.55, m.rim);
  }
}

function crate(c, e, m) {
  const w = e.w ?? 50, h = e.h ?? 46;
  if (e.variant === "pot") {
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, m.shade);
    g.addColorStop(0.55, m.wood);
    g.addColorStop(1, m.woodDark);
    shape(c, g, () => {
      c.moveTo(-w / 2, -h); c.lineTo(-w * 0.33, -4);
      c.quadraticCurveTo(0, 3, w * 0.33, -4); c.lineTo(w / 2, -h);
    });
    ellipse(c, 0, -h, w / 2, 6, m.rim);
    ellipse(c, 0, -h - 1, w * 0.42, 3.8, m.ink);
    stroke(c, m.leafTip, 2, () => {
      c.moveTo(0, -h); c.quadraticCurveTo(1, -h - 16, -12, -h - 24);
      c.moveTo(1, -h - 8); c.quadraticCurveTo(8, -h - 19, 16, -h - 19);
    });
    return;
  }
  ellipse(c, 0, 1, w * 0.64, 5, "rgba(7,11,26,.55)");
  shape(c, m.rim, () => {
    c.moveTo(-w / 2, -h + 4); c.lineTo(-w / 2 + 8, -h);
    c.lineTo(w / 2, -h); c.lineTo(w / 2 - 7, -h + 4);
  });
  for (let i = 0; i < 3; i++) plank(c, m, -w / 2, -h + 4 + i * (h - 4) / 3, w, (h - 4) / 3 - 0.7);
  stroke(c, m.woodDark, 7, () => { c.moveTo(-w / 2 + 5, -4); c.lineTo(w / 2 - 4, -h + 9); });
  stroke(c, m.wood, 2, () => { c.moveTo(-w / 2 + 5, -6); c.lineTo(w / 2 - 5, -h + 9); });
  bolts(c, m, -w / 2 + 5, -h + 9, w - 10);
  bolts(c, m, -w / 2 + 5, -6, w - 10);
}

function plate(c, e, m) {
  const w = e.w ?? 62, height = e.active ? 4 : 8;
  c.fillStyle = m.ink;
  c.fillRect(-w / 2 - 4, -5, w + 8, 7);
  c.fillStyle = e.active ? m.rim : m.stone;
  c.fillRect(-w / 2, -height, w, 4);
  c.fillStyle = e.active ? m.gold : m.rim;
  c.fillRect(-w / 2 + 4, -height, w - 8, 1.3);
  bolts(c, m, -w / 2 + 6, -height + 2, w - 12);
  if (e.active) pool(c, 0, -3, 21, m.glow);
}

function rope(c, e, adventure, m) {
  const locked = adventure.switches.has(e.controls ?? e.switch ?? e.id);
  const tension = locked ? 1 : e.progress;
  const held = adventure.grab?.entity === e;
  plank(c, m, 10, -129, 10, 132);
  plank(c, m, -14, -132, 47, 11);
  ellipse(c, 1, -118, 12, 12, m.ink);
  ellipse(c, 1, -118, 9.5, 9.5, m.rim);
  ellipse(c, 1, -118, 5.3, 5.3, m.ink);
  const tip = held ? e.gripX ?? -14 : (e.pullDir ?? -1) * (14 + 46 * tension);
  stroke(c, m.ink, 6, () => {
    c.moveTo(1, -125); c.quadraticCurveTo(-12, -118, -8, -109);
    c.quadraticCurveTo(-3, -84 + 24 * tension, tip, -26);
    c.quadraticCurveTo(tip - 6, -9, tip + 5, -17);
  });
  stroke(c, tension > 0.35 ? m.gold : m.rim, 2.4, () => {
    c.moveTo(1, -125); c.quadraticCurveTo(-12, -118, -8, -109);
    c.quadraticCurveTo(-3, -84 + 24 * tension, tip, -26);
    c.quadraticCurveTo(tip - 6, -9, tip + 5, -17);
  });
  bolts(c, m, -8, -126, 35);
}

function lamp(c, e, lit, t, m) {
  const h = e.h ?? 59;
  const ring = e.rungAt == null ? 0 : t - e.rungAt;
  const sway = Math.sin(ring * 9) * Math.exp(-ring * 1.8) * 0.27;
  plank(c, m, 13, -h - 12, 7, h + 14, m.stone);
  plank(c, m, -17, -h - 16, 43, 7, m.rim);
  c.save();
  c.translate(-3, -h - 9);
  c.rotate(sway);
  stroke(c, m.rim, 2, () => { c.moveTo(0, 0); c.lineTo(0, 10); });
  if (e.type === "bell") {
    const g = c.createLinearGradient(-14, 0, 14, 0);
    g.addColorStop(0, m.woodDark); g.addColorStop(0.53, m.rim); g.addColorStop(1, m.wood);
    shape(c, g, () => {
      c.moveTo(0, 8); c.bezierCurveTo(12, 7, 7, 22, 14, 27);
      c.quadraticCurveTo(0, 30, -14, 27); c.bezierCurveTo(-7, 22, -12, 7, 0, 8);
    });
    ellipse(c, 0, 28, 14, 3.6, m.shade);
    ellipse(c, 0, 31, 3.6, 3.5, m.gold);
  } else {
    if (lit) pool(c, 0, 21, 42, m.glow);
    shape(c, lit ? m.gold : m.shade, () => {
      c.moveTo(-9, 12); c.lineTo(9, 12); c.lineTo(7, 33); c.lineTo(-7, 33);
    });
    stroke(c, m.shade, 3, () => {
      c.moveTo(-10, 12); c.lineTo(10, 12); c.lineTo(8, 34);
      c.lineTo(-8, 34); c.closePath(); c.moveTo(0, 13); c.lineTo(0, 34);
    });
    shape(c, m.rim, () => {
      c.moveTo(-13, 12); c.lineTo(0, 3); c.lineTo(13, 12);
    });
  }
  c.restore();
}

function valve(c, e, m) {
  const y = -42;
  const radius = 23;
  stroke(c, m.ink, 13, () => {
    c.moveTo(-31, -2); c.lineTo(17, -2);
    c.quadraticCurveTo(29, -2, 29, -14); c.lineTo(29, y + 7);
    c.quadraticCurveTo(29, y, 21, y); c.lineTo(0, y);
  });
  stroke(c, m.rim, 2, () => {
    c.moveTo(-28, -6); c.lineTo(16, -6);
    c.quadraticCurveTo(25, -6, 25, -15); c.lineTo(25, y + 6);
  });
  plank(c, m, -13, -9, 26, 10, m.stone);
  c.fillStyle = m.stone;
  c.fillRect(-6, y, 12, 34);
  const lit = e.active ? m.gold : m.rim;
  ellipse(c, 0, y, radius + 2, radius + 2, m.woodDark);
  stroke(c, m.wood, 3.5, () => c.arc(0, y, radius - 4, 0, Math.PI * 2));
  c.save();
  c.translate(0, y);
  c.rotate((e.progress ?? 0) * Math.PI * 1.5);
  for (let i = 0; i < 4; i++) {
    stroke(c, i === 0 ? lit : m.rim, 2.8, () => { c.moveTo(4, 0); c.lineTo(radius, 0); });
    ellipse(c, radius, 0, 3.5, 3, lit);
    c.rotate(Math.PI / 2);
  }
  ellipse(c, 0, 0, 5, 5, lit);
  c.restore();
  if (e.progress > 0) {
    stroke(c, m.gold, 1.7, () => c.arc(0, y, radius + 1, -Math.PI / 2, (e.progress * 2 - 0.5) * Math.PI));
  }
}

function engraving(c, text, x, y, color) {
  c.font = "600 16px Georgia, serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(text, x, y);
}

function melodyPlaque(c, e, m) {
  const width = e.sequence.length * 22 + 22;
  c.fillStyle = m.woodDark;
  c.fillRect(-4, -61, 8, 61);
  plank(c, m, -width / 2, -69, width, 34, m.wood);
  bolts(c, m, -width / 2 + 5, -63, width - 10);
  for (const [i, note] of e.sequence.entries()) {
    const x = (i - (e.sequence.length - 1) / 2) * 22;
    const done = i < e.progress;
    if (done) ellipse(c, x, -51, 9.5, 10, m.glow);
    engraving(c, note, x, -51, done ? m.gold : rgb(m.mist));
    if (i < e.sequence.length - 1) ellipse(c, x + 11, -51, 1.2, 1.2, m.rim);
  }
}

function chime(c, e, t, m, reducedMotion) {
  const y = -103;
  stroke(c, m.woodDark, 8, () => {
    c.moveTo(-34, 0); c.lineTo(-34, y + 12);
    c.quadraticCurveTo(-34, y - 11, -12, y - 11); c.lineTo(10, y - 11);
  });
  stroke(c, m.rim, 1.4, () => { c.moveTo(-31, -5); c.lineTo(-31, y + 10); });
  plank(c, m, -45, -8, 21, 9, m.stone);
  const age = t - (e.rungAt ?? -Infinity);
  const ringing = age >= 0 && age < 1;
  const s = 1.05 - (e.note - 1) * 0.13;
  c.save();
  c.translate(0, y - 11);
  if (ringing && !reducedMotion) c.rotate(Math.sin(age * 19) * (1 - age) * 0.34);
  c.scale(s, s);
  if (ringing) pool(c, 0, 26, 39, rgba(m.warmth, (1 - age) * 0.26));
  stroke(c, m.rim, 2.2, () => { c.moveTo(0, 0); c.lineTo(0, 16); });
  shape(c, m.wood, () => {
    c.moveTo(-10, 17); c.quadraticCurveTo(0, 10, 10, 17);
    c.bezierCurveTo(14, 24, 11, 33, 23, 42); c.quadraticCurveTo(0, 49, -23, 42);
    c.bezierCurveTo(-11, 33, -14, 24, -10, 17);
  });
  stroke(c, e.active ? m.gold : m.rim, 2, () => {
    c.moveTo(-20, 42); c.quadraticCurveTo(0, 46, 20, 42);
    c.moveTo(-7, 18); c.quadraticCurveTo(-12, 31, -15, 36);
  });
  ellipse(c, 0, 47, 3.7, 4.2, e.active ? m.gold : m.rim);
  c.restore();
  plank(c, m, -11, -41, 22, 23, m.woodDark);
  engraving(c, e.note, 0, -29, e.active ? m.gold : rgb(m.mist));
}

function cover(c, e, region, m) {
  const h = e.h ?? 64;
  if (["city", "bridge", "station", "observatory", "home"].includes(region) && e.variant !== "grass") {
    for (let x = 7; x < e.w - 8; x += 38) {
      const height = h - ((x * 7) % 18);
      const gradient = c.createLinearGradient(x, 0, x + 34, 0);
      gradient.addColorStop(0, m.stone);
      gradient.addColorStop(1, m.shade);
      c.fillStyle = gradient;
      c.fillRect(x, -height, 29, height);
      c.fillStyle = m.rim;
      c.fillRect(x - 4, -height - 5, 38, 4);
      for (let y = -height + 7; y < 0; y += 11) {
        stroke(c, "rgba(10,17,28,.32)", 0.8, () => {
          c.moveTo(x, y); c.lineTo(x + 29, y);
          c.moveTo(x + (y % 2 ? 11 : 18), y); c.lineTo(x + (y % 2 ? 11 : 18), y + 10);
        });
      }
    }
    return;
  }
  for (let x = 2; x < e.w; x += 7) {
    const height = h * (0.58 + 0.42 * Math.sin(x * 19) ** 2);
    const lean = Math.sin(x * 1.26) * 16;
    shape(c, x % 3 ? m.leaf : m.leafTip, () => {
      c.moveTo(x - 5, 2); c.quadraticCurveTo(x - 4, -height * 0.68, x + lean, -height);
      c.quadraticCurveTo(x + 4, -height * 0.5, x + 5, 2);
    });
    if (x % 3 === 1) ellipse(c, x + lean, -height, 1.45, 4.1, m.leafTip);
  }
}

function rootCanopy(c, e, m) {
  const { w, h } = e;
  const hollow = c.createLinearGradient(0, -h, 0, 0);
  hollow.addColorStop(0, m.ink);
  hollow.addColorStop(1, "transparent");
  c.fillStyle = hollow;
  c.fillRect(3, -h, w - 9, h);
  shape(c, m.leaf, () => {
    c.moveTo(-26, 4);
    c.bezierCurveTo(-11, -21, -31, -116, -41, -h - 44);
    c.quadraticCurveTo(-14, -h - 32, -4, -h - 57);
    c.quadraticCurveTo(7, -h - 19, 30, -h - 21);
    c.bezierCurveTo(53, -h - 26, w - 31, -h - 5, w + 11, -h - 15);
    c.quadraticCurveTo(w + 5, -h - 5, w - 8, -h + 3);
    c.bezierCurveTo(w - 43, -h + 14, 23, -h - 3, 10, -h + 21);
    c.quadraticCurveTo(0, -33, -7, 3);
  });
  stroke(c, m.leafTip, 2.4, () => {
    c.moveTo(-16, -24);
    c.bezierCurveTo(-11, -65, -16, -h - 41, -34, -h - 39);
    c.moveTo(2, -h - 19);
    c.bezierCurveTo(32, -h - 3, w - 13, -h - 6, w + 1, -h - 10);
  });
  stroke(c, m.leafTip, 1.65, () => {
    c.moveTo(45, -h + 4); c.quadraticCurveTo(35, -h + 15, 29, -h + 17);
    c.moveTo(72, -h + 7); c.quadraticCurveTo(78, -h + 12, 72, -h + 24);
  });
}

const rainDrops = (() => {
  const rng = random(1407);
  return Array.from({ length: 184 }, () => ({
    spread: rng(), cycle: rng(), fall: 0.8 + rng() * 0.65,
    length: 11 + rng() * 21,
  }));
})();

function rain(c, view, adventure, m, reducedMotion) {
  const shelter = adventure?.rainShelter;
  const strength = adventure?.rainStrength;
  if (!shelter || !strength) return;
  const { camera, w } = view;
  const left = shelter.x - 460, right = adventure.stage.exit.x + 185;
  if (camera.x + w < left || camera.x > right) return;
  const top = shelter.y - 790, roof = shelter.y - shelter.h;
  const end = shelter.y + 55;
  const time = adventure.time * (reducedMotion ? 0.63 : 1);
  c.save();
  c.translate(-camera.x, -camera.y);
  const veil = c.createLinearGradient(left, 0, right, 0);
  veil.addColorStop(0, "transparent");
  veil.addColorStop(0.53, rgba(m.water, 0.24 * strength));
  veil.addColorStop(1, "transparent");
  c.fillStyle = veil;
  c.fillRect(left, top, right - left, end - top);
  c.strokeStyle = rgba(m.mist, (reducedMotion ? 0.29 : 0.47) * strength);
  c.lineWidth = 1.05;
  c.beginPath();
  const count = reducedMotion ? 74 : rainDrops.length;
  for (let i = 0; i < count; i++) {
    const drop = rainDrops[i];
    const fall = (drop.cycle + time * drop.fall) % 1;
    const x = lerp(left, right - 100, drop.spread) + fall * 100;
    const y = lerp(top, end, fall);
    if (x < camera.x - 24 || x > camera.x + w + 24) continue;
    const underRoots = x >= shelter.x - 4 && x <= shelter.x + shelter.w + 5;
    const stop = underRoots ? roof : x < shelter.x - 32 ? end : shelter.y;
    const tip = Math.min(y + drop.length, stop);
    if (y < tip) {
      c.moveTo(x, y);
      c.lineTo(x + (tip - y) * 0.16, tip);
    }
  }
  c.stroke();
  for (let i = 0; i < 13; i++) {
    const x = shelter.x - 24 + i * 36;
    if (x >= shelter.x && x <= shelter.x + shelter.w) continue;
    const phase = (time * 1.9 + i * 0.37) % 1;
    const opacity = (1 - smooth(0, 1, phase)) * strength * 0.48;
    ellipse(c, x, shelter.y - 1, 2 + phase * 7, 0.45 + phase, rgba(m.mist, opacity));
  }
  c.restore();
}

function rideCables(c, e, m) {
  const start = e.startX, end = start + (e.range ?? 280), y = e.startY;
  for (const x of [start, end]) {
    plank(c, m, x - 49, y - 155, 11, 160, m.stone);
    plank(c, m, x - 54, y - 158, 66, 8);
    stroke(c, m.stone, 2, () => { c.moveTo(x - 47, y - 102); c.lineTo(x + 4, y - 154); });
  }
  stroke(c, m.ink, 4, () => {
    c.moveTo(start, y - 154); c.quadraticCurveTo((start + end) / 2, y - 127, end, y - 154);
  });
  stroke(c, m.rim, 1, () => {
    c.moveTo(start, y - 155); c.quadraticCurveTo((start + end) / 2, y - 128, end, y - 155);
  });
}

function basket(c, e, t, m) {
  const half = e.w / 2;
  const lean = Math.sin((e.phase ?? 0) * Math.PI * 2) * 10;
  const trolleyY = e.startY - 151 + 15 * Math.sin((e.phase ?? 0) * Math.PI) ** 2 - e.y;
  stroke(c, m.rim, 2.5, () => {
    c.moveTo(-half + 4, 0); c.lineTo(lean, trolleyY); c.lineTo(half - 4, 0);
  });
  ellipse(c, lean, trolleyY, 8, 8, m.ink);
  ellipse(c, lean, trolleyY, 4, 4, m.rim);
  shape(c, m.woodDark, () => {
    c.moveTo(-half, 0); c.lineTo(half, 0); c.lineTo(half - 11, 25);
    c.quadraticCurveTo(0, 31, -half + 11, 25);
  });
  for (let x = -half + 11; x < half - 8; x += 9) {
    stroke(c, m.wood, 1.3, () => { c.moveTo(x, 1); c.lineTo(x * 0.8, 24); });
  }
  for (const y of [5, 11, 17, 22]) {
    stroke(c, m.grain, 1, () => {
      c.moveTo(-half + y * 0.43, y); c.quadraticCurveTo(0, y + 7, half - y * 0.43, y);
    });
  }
  plank(c, m, -half, 0, e.w, 5, m.rim);
  ellipse(c, half - 9, 6, 2.1, 2.1, Math.sin(t * 2) > 0 ? m.gold : m.wood);
}

function boat(c, e, t, m) {
  const half = e.w / 2;
  const ripple = rgba(m.mist, 0.22);
  for (let i = 0; i < 4; i++) {
    const dx = (Math.sin(t * 1.4 + i * 6) * 0.5 + 0.5) * 38;
    stroke(c, ripple, 1, () => {
      c.moveTo(-half - dx, 22 + i * 6);
      c.quadraticCurveTo(0, 31 + i * 6, half + dx, 22 + i * 6);
    });
  }
  const g = c.createLinearGradient(0, 0, 0, 29);
  g.addColorStop(0, m.wood); g.addColorStop(0.65, m.stone); g.addColorStop(1, m.ink);
  shape(c, g, () => {
    c.moveTo(-half - 8, -6); c.quadraticCurveTo(-half * 0.7, 3, 0, 0);
    c.quadraticCurveTo(half * 0.7, 3, half + 8, -6);
    c.quadraticCurveTo(half - 13, 28, half - 27, 30);
    c.lineTo(-half + 26, 30); c.quadraticCurveTo(-half + 7, 26, -half - 8, -6);
  });
  for (const y of [8, 16, 23])
    stroke(c, ripple, 1, () => {
      c.moveTo(-half + y * 0.70, y); c.quadraticCurveTo(0, y + 5, half - y * 0.70, y);
    });
  plank(c, m, -half + 3, 0, e.w - 6, 5, m.rim);
  stroke(c, m.rim, 3, () => { c.moveTo(-half + 18, -14); c.lineTo(-half + 39, 38); });
  pool(c, half - 14, -10, 23, m.glow);
  ellipse(c, half - 14, -10, 2.6, 4.7, m.gold);
}

function crow(c, e, t, m) {
  c.translate((e.patrolX ?? e.x) - e.x, (e.patrolY ?? e.y - 111) - e.y);
  const dir = e.dir ?? 1;
  const flap = Math.sin(t * 8 + e.x) * (e.alert > 0.18 ? 20 : 13);
  c.scale(dir, 1);
  shape(c, m.ink, () => {
    c.moveTo(-9, 7); c.bezierCurveTo(-10, -8, 8, -15, 17, -9);
    c.quadraticCurveTo(24, -10, 24, -4); c.lineTo(33, -2);
    c.lineTo(22, 2); c.quadraticCurveTo(11, 13, -4, 12);
    c.lineTo(-23, 18); c.lineTo(-17, 8); c.lineTo(-27, 9);
  });
  shape(c, m.shade, () => {
    c.moveTo(12, 4); c.quadraticCurveTo(-1, -9, -18, -14 - flap);
    c.quadraticCurveTo(-34, -13 - flap, -47, -1 - flap);
    c.lineTo(-37, 1 - flap); c.lineTo(-40, 6 - flap);
    c.lineTo(-28, 5 - flap); c.quadraticCurveTo(-21, 10, 0, 10);
  });
  stroke(c, rgba(m.mist, 0.26), 1, () => {
    c.moveTo(-45, -1 - flap); c.quadraticCurveTo(-20, -23 - flap, 5, 0);
  });
  if (e.alert > 0.18) {
    pool(c, 21, -6, 16, dangerGlow);
    stroke(c, danger, 1.7, () => c.arc(6, -4, 37, -2.95, -2.95 + 2.77 * e.alert));
  }
  ellipse(c, 21, -6, 1.6, 1.55, e.alert > 0.18 ? m.gold : m.rim);
}

const kittenScale = 0.52;
const kittenAnimations = new WeakMap();
const kittenBounds = { w: 108, h: 84, x: 54, y: 62 };
let kittenSurface, kittenContext, kittenDensity;

function kittenPose(e, t) {
  const x = e.x / kittenScale, y = e.y / kittenScale;
  const previous = kittenAnimations.get(e);
  const dt = t - (previous?.time ?? t);
  const p = dt >= 0 && dt < 0.16 && previous
    ? previous.pose : { x, y, vx: 0, vy: 0, dir: e.dir || 1 };
  if (dt === 0 && p.rig) return p;
  const step = dt > 0 && dt < 0.16 ? dt : 1 / 60;
  const vx = (x - p.x) / step;
  const vy = (y - p.y) / step;
  const grounded = !e.jump;
  const events = {
    jumped: p.grounded === true && !grounded,
    landed: p.grounded === false && grounded ? Math.max(0, p.vy) : 0,
  };
  Object.assign(p, {
    x, y, vx, vy, accel: (vx - p.vx) / step, dir: e.dir || 1, grounded,
    motion: grounded ? "ground" : "air", sit: e.waiting ? 0.38 : 0,
  });
  updateCatRig(p, step, { events });
  kittenAnimations.set(e, { pose: p, time: t });
  return p;
}

function kitten(c, e, t, m) {
  const p = kittenPose(e, t);
  const transform = c.getTransform();
  const density = clamp(Math.ceil(Math.hypot(transform.a, transform.b)), 1, 3);
  const { w, h, x, y } = kittenBounds;
  if (!kittenSurface || kittenDensity !== density) {
    kittenSurface = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(w * density, h * density)
      : Object.assign(document.createElement("canvas"), { width: w * density, height: h * density });
    kittenContext = kittenSurface.getContext("2d");
    kittenDensity = density;
  }
  const s = kittenContext;
  s.setTransform(density, 0, 0, density, 0, 0);
  s.clearRect(0, 0, w, h);
  s.save();
  s.translate(x, y);
  s.scale(kittenScale, kittenScale);
  s.translate(-p.x, -p.y);
  drawCatContour(s, p, t);
  s.restore();
  s.save();
  s.globalCompositeOperation = "source-in";
  s.fillStyle = m.kitten;
  s.fillRect(0, 0, w, h);
  s.restore();
  pool(c, 0, -13, 26, rgba(m.warmth, 0.10));
  c.save();
  c.globalAlpha *= 0.9;
  c.drawImage(kittenSurface, -x, -y, w, h);
  c.restore();
  if (e.waiting || !e.active) {
    const alpha = (1 + Math.sin(t * 4)) / 2;
    ellipse(c, (e.dir || 1) * 21, -35 - alpha * 6, 1.3, 1.3, rgba(m.warmth, 0.28 + alpha * 0.49));
  }
}

function guardian(c, e, t, m) {
  const lit = e.active, blink = Math.sin(t * 0.76) > 0.996;
  const body = c.createLinearGradient(-86, -160, 88, 52);
  body.addColorStop(0, m.stone);
  body.addColorStop(0.6, m.shade);
  body.addColorStop(1, m.ink);
  shape(c, body, () => {
    c.moveTo(-121, 11); c.bezierCurveTo(-128, -36, -106, -73, -77, -78);
    c.bezierCurveTo(-66, -112, -46, -137, -30, -141);
    c.lineTo(-28, -204); c.lineTo(6, -169); c.quadraticCurveTo(24, -178, 45, -163);
    c.lineTo(82, -195); c.lineTo(76, -146); c.bezierCurveTo(105, -138, 108, -96, 83, -81);
    c.bezierCurveTo(113, -52, 110, -15, 132, 12); c.closePath();
  });
  stroke(c, rgba(m.mist, lit ? 0.29 : 0.20), 1.8, () => {
    c.moveTo(-121, 10); c.bezierCurveTo(-128, -36, -106, -73, -77, -78);
    c.bezierCurveTo(-66, -112, -46, -137, -30, -141);
    c.lineTo(-28, -204); c.lineTo(6, -169); c.quadraticCurveTo(24, -178, 45, -163);
    c.lineTo(82, -195); c.lineTo(76, -146);
  });
  stroke(c, m.shade, 12, () => {
    c.moveTo(-77, -33); c.bezierCurveTo(-190, 18, -180, -86, -139, -71);
  });
  const marks = rgba(m.mist, 0.25);
  stroke(c, marks, 1.2, () => {
    c.moveTo(-77, -36); c.bezierCurveTo(-180, 8, -179, -83, -139, -72);
    c.moveTo(-72, -8); c.bezierCurveTo(-26, -62, -45, -99, -13, -130);
    c.moveTo(42, -80); c.lineTo(39, -55); c.lineTo(64, -35); c.lineTo(63, -12);
    c.moveTo(-9, -142); c.lineTo(9, -155); c.lineTo(38, -146);
    c.moveTo(54, -144); c.lineTo(63, -161); c.lineTo(72, -167);
  });
  for (const [x, y] of [[15, -119], [63, -122]]) {
    if (lit) pool(c, x, y, 23, m.glow);
    stroke(c, lit ? m.gold : m.rim, lit ? 2.5 : 1.6, () => {
      c.moveTo(x - 8, y); c.quadraticCurveTo(x, y + (lit && !blink ? -8 : 5), x + 8, y);
    });
  }
  stroke(c, marks, 1.1, () => {
    c.moveTo(53, -101); c.lineTo(61, -99); c.lineTo(57, -92);
    c.moveTo(28, -98); c.quadraticCurveTo(5, -102, -7, -96);
    c.moveTo(30, -92); c.quadraticCurveTo(8, -96, -2, -88);
    c.moveTo(68, -99); c.quadraticCurveTo(81, -108, 104, -104);
    c.moveTo(69, -93); c.quadraticCurveTo(92, -98, 104, -94);
  });
}

function gale(c, e, t, m) {
  if (!e.active) return;
  const w = e.w, h = e.h ?? 155;
  for (let i = 0; i < Math.min(20, w / 21); i++) {
    const reverse = (e.force ?? -550) < 0 ? -1 : 1;
    const x = ((i * 87 + t * 225 * reverse) % w + w) % w;
    const y = -(i * 73 % h) + Math.sin(t * 1.9 + i * 8) * 6;
    const alpha = 0.2 * Math.sin(Math.PI * x / w);
    stroke(c, rgba(m.mist, alpha), i % 4 === 0 ? 1.2 : 0.75, () => {
      c.moveTo(x, y); c.quadraticCurveTo(x + reverse * 21, y - 8, x + reverse * 41, y - 2);
    });
  }
}

function fragile(c, e, t, m) {
  const w = e.w ?? 120;
  const y = e.active ? Math.min(120, (3.3 - e.timer) ** 2 * 125) : 0;
  c.globalAlpha *= e.active ? clamp((e.timer - 2.65) * 1.7, 0, 1) : 1;
  for (let x = 0; x < w; x += 27) {
    const shake = Math.sin(x * 0.43 + t * 55) * e.progress * 2.8;
    const width = Math.min(26, w - x);
    c.save(); c.translate(x, y + shake);
    c.rotate(e.active ? (x % 5 - 2) * y * 0.008 : shake * 0.008);
    plank(c, m, 0, 0, width, 11, m.rim);
    if (width > 12) bolts(c, m, 3, 5, width - 7);
    stroke(c, m.ink, 1.1, () => {
      c.moveTo(width * 0.66, 0); c.lineTo(width * 0.41, 5);
      c.lineTo(width * 0.59, 7); c.lineTo(width * 0.38, 11);
    });
    c.restore();
  }
}

function beam(c, e, t, m) {
  c.translate(0, Math.sin(t * 44) * e.progress * 2);
  c.save();
  c.globalAlpha *= 0.76;
  plank(c, m, 0, 0, e.w, 13, m.rim);
  c.restore();
  for (const x of [5, e.w - 7]) {
    c.fillStyle = m.rim;
    c.fillRect(x, -1, 3, 16);
  }
  if (e.progress > 0) gale(c, { ...e, active: true, h: 44 }, t, m);
}

function flood(c, e, t, m) {
  const { w } = e;
  const y = (e.waterY ?? e.y + (e.h ?? 126)) - e.y;
  const g = c.createLinearGradient(0, y, 0, y + 93);
  g.addColorStop(0, rgba(m.water, 0.55)); g.addColorStop(1, rgba(m.water, 0.13));
  shape(c, g, () => {
    c.moveTo(0, y + Math.sin(t * 3) * 2.5);
    for (let i = 9; i < w; i += 9) c.lineTo(i, y + Math.sin(t * 3 + i * 0.049) * 2.5);
    c.lineTo(w, y); c.lineTo(w, y + 176); c.lineTo(0, y + 176);
  });
  for (let i = 0; i < Math.min(30, w / 17); i++) {
    const x = (i * 137 + t * 23) % w;
    const depth = (i * 29 % 80) * 0.7;
    stroke(c, rgba(m.mist, 0.33 - depth / 210), depth < 8 ? 1.6 : 1, () => {
      c.moveTo(x - 8, y + depth); c.lineTo(Math.min(w, x + 19 + depth * 0.4), y + depth - 1);
    });
  }
  for (const x of [3, w - 3]) {
    stroke(c, m.stone, 2, () => { c.moveTo(x, -19); c.lineTo(x, y + 29); });
    ellipse(c, x, -20, 3.2, 3.9, e.warning || e.active ? m.gold : m.rim);
    if (e.warning) pool(c, x, -20, 21, m.glow);
  }
}

function train(c, e, m) {
  const w = e.w;
  stroke(c, m.rim, 2, () => {
    c.moveTo(-10, 4); c.lineTo(w + 12, 4); c.moveTo(-10, 12); c.lineTo(w + 12, 12);
  });
  for (let x = 0; x < w; x += 17) plank(c, m, x, 2, 7, 15);
  if (!e.active) return;
  const length = e.length ?? 196;
  const x = e.trainX - e.x;
  c.save();
  c.beginPath(); c.rect(-36, -107, w + 72, 131); c.clip();
  c.translate(x, 0);
  const g = c.createLinearGradient(0, -69, 0, 0);
  g.addColorStop(0, m.stone); g.addColorStop(1, m.ink);
  shape(c, g, () => {
    c.moveTo(0, -62); c.lineTo(length - 22, -62); c.quadraticCurveTo(length + 4, -58, length, -22);
    c.lineTo(length, -1); c.lineTo(0, -1);
  });
  for (let a = 9; a < length - 17; a += 32) {
    c.fillStyle = m.ink; c.fillRect(a, -50, 25, 30);
    c.fillStyle = m.glow; c.fillRect(a + 3, -46, 19, 21);
    c.fillStyle = m.shade; c.fillRect(a + 12, -46, 1.7, 21);
  }
  for (let a = 19; a < length; a += 33) ellipse(c, a, 1, 9, 9, m.ink);
  pool(c, length - 7, -13, 37, m.glow);
  ellipse(c, length - 7, -13, 4, 4, m.gold);
  c.restore();
}

function signals(c, e, t, m) {
  const count = Math.max(1, Math.ceil(e.w / 360));
  const warning = e.active || (e.warning && Math.sin(t * 21) > -0.3);
  for (let i = 0; i <= count; i++) {
    const x = e.w * i / count;
    stroke(c, m.stone, 3, () => { c.moveTo(x, 0); c.lineTo(x, -44); });
    ellipse(c, x, -47, 6, 8, m.ink);
    if (warning) pool(c, x, -47, 23, dangerGlow);
    ellipse(c, x, -47, warning ? 3.25 : 2, warning ? 3.75 : 2, warning ? danger : m.rim);
  }
}

function doorway(c, w, open, h, m) {
  c.fillStyle = m.ink;
  c.fillRect(0, -h, w, h);
  if (open) pool(c, w / 2, -h * 0.45, 45, m.glow);
  stroke(c, open ? m.gold : m.rim, open ? 2 : 3, () => {
    c.moveTo(0, 0); c.lineTo(0, -h + 10); c.quadraticCurveTo(w / 2, -h - 9, w, -h + 10);
    c.lineTo(w, 0);
  });
  if (!open) {
    for (let x = 5; x < w; x += 11) plank(c, m, x, -h + 12, 3, h - 12, m.stone);
    ellipse(c, w / 2, -27, 5, 5, m.gold);
  }
}

function mouse(c, e, t, m) {
  const opening = e.burrowX - e.x;
  ellipse(c, opening, -2, 11, 4, m.shade);
  ellipse(c, opening, -1.5, 8, 2.7, m.ink);
  if (e.progress === 1) return;

  const tuck = Math.max(0, (e.progress - 0.71) / 0.29);
  const scurry = Math.sin(t * (e.progress > 0 ? 37 : 12));
  c.globalAlpha *= 1 - tuck;
  c.scale(e.dir * (1 - tuck * 0.3), 1 - tuck * 0.65);
  c.translate(0, -Math.abs(scurry) * (e.progress > 0 ? 2.1 : 0.65));
  ellipse(c, -2, -1, 13, 2.5, m.shade);
  stroke(c, m.rim, 1.65, () => {
    c.moveTo(-9, -5);
    c.bezierCurveTo(-15, -1, -22, -1 + scurry, -25, -5 + scurry * 1.8);
  });
  ellipse(c, -3, -7, 11, 6, m.rim);
  shape(c, m.rim, () => {
    c.moveTo(0, -5);
    c.quadraticCurveTo(3, -17, 15, -6);
    c.quadraticCurveTo(10, -2, 0, -5);
  });
  ellipse(c, 4, -12.5, 3.9, 4.5, m.wood);
  ellipse(c, 4.4, -12.9, 2.1, 2.7, m.rim);
  ellipse(c, 10.1, -8, 1.1, 1.1, m.ink);
  ellipse(c, 15, -6, 1.1, 1.1, m.wood);
}

function forVisible(c, view, state, draw) {
  const { adventure } = state;
  if (!adventure) return;
  const { camera, w } = view;
  c.save();
  c.translate(-camera.x, -camera.y);
  for (const entity of adventure.entities) {
    const extent = Math.max(200, Math.abs(entity.range ?? 0), entity.w ?? 0);
    if (Math.max(entity.startX, entity.x) + extent < camera.x - 100
      || Math.min(entity.startX, entity.x) - extent > camera.x + w + 100) continue;
    c.save();
    c.translate(entity.x, entity.y);
    draw(entity, adventure.time, adventure);
    c.restore();
  }
  c.restore();
}

export function drawAdventureBackground(c, view, state, p = defaultPalette, reducedMotion = false) {
  const m = materials(p);
  rain(c, view, state.adventure, m, reducedMotion);
  forVisible(c, view, state, (e, t, adventure) => {
    switch (e.type) {
      case "guardian": guardian(c, e, t, m); break;
      case "cover":
        if (e.variant === "rain-shelter") rootCanopy(c, e, m);
        else cover(c, e, adventure.stage.region, m);
        break;
      case "basket":
        c.translate(-e.x, -e.y);
        rideCables(c, e, m);
        break;
      case "flood": flood(c, e, t, m); break;
      case "train": train(c, e, m); break;
    }
  });
  const adventure = state.adventure;
  if (!adventure) return;
  const moonlight = new Set(adventure.entities
    .filter(({ type, active }) => type === "guardian" && active)
    .map((entity) => entity.controls ?? entity.switch ?? entity.id));
  if (!moonlight.size) return;
  const camera = view.camera;
  const pathLight = rgba(m.mist, 0.39);
  c.save();
  c.translate(-camera.x, -camera.y);
  for (const surface of adventure.stage.platforms) {
    const { x, y, w } = surface;
    if (!moonlight.has(surface.requires) || x + w < camera.x - 100
      || x > camera.x + view.w + 100) continue;
    const light = c.createLinearGradient(0, y - 10, 0, y + 26);
    light.addColorStop(0, "transparent"); light.addColorStop(0.27, pathLight);
    light.addColorStop(1, "transparent");
    c.fillStyle = light;
    c.fillRect(x, y - 10, w, 36);
    const t = adventure.time;
    for (let i = 1; i < w; i += 29) {
      const raised = Math.sin(i * 5 + t * 1.5) * 5;
      ellipse(c, x + i, y - 6 - raised, 1.5, 1, pathLight);
    }
  }
  c.restore();
}

export function drawAdventure(c, view, state, p = defaultPalette, reducedMotion = false) {
  const m = materials(p);
  const nearby = state.player && state.adventure?.nearby(state.player);
  forVisible(c, view, state, (e, t, adventure) => {
    if (e === nearby && e.type !== "kitten") {
      const alpha = 0.1 + (0.5 + 0.5 * Math.sin(t * 3.2)) * 0.06;
      ellipse(c, 0, 0, e.type === "mouse" ? 15 : 27, 4.5, rgba(m.warmth, alpha));
    }
    switch (e.type) {
      case "crate": crate(c, e, m); break;
      case "plate": plate(c, e, m); break;
      case "rope": rope(c, e, adventure, m); break;
      case "valve": valve(c, e, m); break;
      case "melody": melodyPlaque(c, e, m); break;
      case "chime": chime(c, e, t, m, reducedMotion); break;
      case "bell":
      case "lantern": lamp(c, e, adventure.switches.has(e.controls ?? e.switch ?? e.id), t, m); break;
      case "basket": basket(c, e, t, m); break;
      case "boat": boat(c, e, t, m); break;
      case "crow": crow(c, e, t, m); break;
      case "mouse": mouse(c, e, t, m); break;
      case "kitten":
        c.globalAlpha *= e.opacity ?? 1;
        c.scale(1-(e.homeDepth??0)*.6,1-(e.homeDepth??0)*.08);
        kitten(c, e, t, m); break;
      case "fragile": fragile(c, e, t, m); break;
      case "wind": gale(c, e, t, m); break;
      case "beam": beam(c, e, t, m); break;
      case "train": signals(c, e, t, m); break;
      case "gate": doorway(c, e.w, e.active, Math.min(105, e.h ?? 70), m); break;
    }
  });
  const effect = state.adventure?.meow;
  if (!effect) return;
  const age = state.adventure.time - effect.time;
  if (age > 0.45) return;
  c.save();
  c.translate(effect.x - view.camera.x, effect.y - view.camera.y);
  for (let i = 0; i < 2; i++) {
    const radius = 20 + 76 * age - 6 * i;
    stroke(c, rgba(m.mist, (1 - age / 0.45) * 0.42), 1.3, () => {
      c.arc(0, 0, radius, -2.35, -0.75);
    });
  }
  c.restore();
}
