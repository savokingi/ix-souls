import { clamp } from "./math.js";
import { drawCatContour, updateCatRig } from "./cat.js?v=0.6.0";

const ink = "#10192a";
const edge = "#8399a2";
const silver = "#b8dadd";
const gold = "#dfb47a";
const woodLight = "#78635c";
const woodDark = "#292836";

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

function plank(c, x, y, w, h, tone = woodLight) {
  const gradient = c.createLinearGradient(0, y, 0, y + h);
  gradient.addColorStop(0, tone);
  gradient.addColorStop(1, woodDark);
  c.fillStyle = gradient;
  c.fillRect(x, y, w, h);
  c.fillStyle = "rgba(227,200,163,.22)";
  c.fillRect(x + 2, y + 1, w - 4, 1);
  for (let i = 0; i < 3; i++) {
    stroke(c, "rgba(22,20,34,.43)", 0.75, () => {
      const offset = y + h * (0.32 + i * 0.2);
      c.moveTo(x + 3 + i * 2, offset);
      c.bezierCurveTo(x + w * 0.3, offset + 2, x + w * 0.6, offset - 1, x + w - 3, offset);
    });
  }
}

function bolts(c, x, y, w) {
  for (const a of [x, x + w]) {
    ellipse(c, a, y, 1.8, 1.8, "#141823");
    ellipse(c, a - 0.3, y - 0.6, 0.8, 0.55, "#a9a09a");
  }
}

function crate(c, e) {
  const w = e.w ?? 50, h = e.h ?? 46;
  if (e.variant === "pot") {
    const g = c.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, "#3d3049");
    g.addColorStop(0.55, "#987376");
    g.addColorStop(1, "#54394e");
    shape(c, g, () => {
      c.moveTo(-w / 2, -h); c.lineTo(-w * 0.33, -4);
      c.quadraticCurveTo(0, 3, w * 0.33, -4); c.lineTo(w / 2, -h);
    });
    ellipse(c, 0, -h, w / 2, 6, "#b28a81");
    ellipse(c, 0, -h - 1, w * 0.42, 3.8, "#302d35");
    stroke(c, "#779881", 2, () => {
      c.moveTo(0, -h); c.quadraticCurveTo(1, -h - 16, -12, -h - 24);
      c.moveTo(1, -h - 8); c.quadraticCurveTo(8, -h - 19, 16, -h - 19);
    });
    return;
  }
  ellipse(c, 0, 1, w * 0.64, 5, "rgba(7,11,26,.55)");
  shape(c, "#9d7e63", () => {
    c.moveTo(-w / 2, -h + 4); c.lineTo(-w / 2 + 8, -h);
    c.lineTo(w / 2, -h); c.lineTo(w / 2 - 7, -h + 4);
  });
  for (let i = 0; i < 3; i++) plank(c, -w / 2, -h + 4 + i * (h - 4) / 3, w, (h - 4) / 3 - 0.7);
  stroke(c, "#302b36", 7, () => { c.moveTo(-w / 2 + 5, -4); c.lineTo(w / 2 - 4, -h + 9); });
  stroke(c, "#685750", 2, () => { c.moveTo(-w / 2 + 5, -6); c.lineTo(w / 2 - 5, -h + 9); });
  bolts(c, -w / 2 + 5, -h + 9, w - 10);
  bolts(c, -w / 2 + 5, -6, w - 10);
}

function plate(c, e) {
  const w = e.w ?? 62, height = e.active ? 4 : 8;
  c.fillStyle = ink;
  c.fillRect(-w / 2 - 4, -5, w + 8, 7);
  c.fillStyle = e.active ? "#829c94" : "#505f70";
  c.fillRect(-w / 2, -height, w, 4);
  c.fillStyle = e.active ? silver : gold;
  c.fillRect(-w / 2 + 4, -height, w - 8, 1.3);
  bolts(c, -w / 2 + 6, -height + 2, w - 12);
  if (e.active) pool(c, 0, -3, 25, "rgba(155,226,228,.26)");
}

function rope(c, e, adventure) {
  const locked = adventure.switches.has(e.controls ?? e.switch ?? e.id);
  const tension = locked ? 1 : e.progress;
  const held = adventure.grab?.entity === e;
  plank(c, 10, -129, 10, 132, "#63545c");
  plank(c, -14, -132, 47, 11);
  ellipse(c, 1, -118, 12, 12, "#1c2030");
  ellipse(c, 1, -118, 9.5, 9.5, "#74656a");
  ellipse(c, 1, -118, 5.3, 5.3, ink);
  const tip = held ? e.gripX ?? -14 : (e.pullDir ?? -1) * (14 + 46 * tension);
  stroke(c, "#282233", 6, () => {
    c.moveTo(1, -125); c.quadraticCurveTo(-12, -118, -8, -109);
    c.quadraticCurveTo(-3, -84 + 24 * tension, tip, -26);
    c.quadraticCurveTo(tip - 6, -9, tip + 5, -17);
  });
  stroke(c, tension > 0.35 ? gold : "#ac8c75", 2.4, () => {
    c.moveTo(1, -125); c.quadraticCurveTo(-12, -118, -8, -109);
    c.quadraticCurveTo(-3, -84 + 24 * tension, tip, -26);
    c.quadraticCurveTo(tip - 6, -9, tip + 5, -17);
  });
  bolts(c, -8, -126, 35);
}

function lamp(c, e, lit, t) {
  const h = e.h ?? 59;
  const ring = e.rungAt == null ? 0 : t - e.rungAt;
  const sway = Math.sin(ring * 9) * Math.exp(-ring * 1.8) * 0.27;
  plank(c, 13, -h - 12, 7, h + 14, "#526471");
  plank(c, -17, -h - 16, 43, 7, "#697987");
  c.save();
  c.translate(-3, -h - 9);
  c.rotate(sway);
  stroke(c, edge, 2, () => { c.moveTo(0, 0); c.lineTo(0, 10); });
  if (e.type === "bell") {
    const g = c.createLinearGradient(-14, 0, 14, 0);
    g.addColorStop(0, "#60464e"); g.addColorStop(0.53, "#b29273"); g.addColorStop(1, "#73534f");
    shape(c, g, () => {
      c.moveTo(0, 8); c.bezierCurveTo(12, 7, 7, 22, 14, 27);
      c.quadraticCurveTo(0, 30, -14, 27); c.bezierCurveTo(-7, 22, -12, 7, 0, 8);
    });
    ellipse(c, 0, 28, 14, 3.6, "#483643");
    ellipse(c, 0, 31, 3.6, 3.5, gold);
  } else {
    if (lit) pool(c, 0, 21, 58, "rgba(255,195,112,.35)");
    shape(c, lit ? "#f8d69b" : "#323544", () => {
      c.moveTo(-9, 12); c.lineTo(9, 12); c.lineTo(7, 33); c.lineTo(-7, 33);
    });
    stroke(c, "#38313d", 3, () => {
      c.moveTo(-10, 12); c.lineTo(10, 12); c.lineTo(8, 34);
      c.lineTo(-8, 34); c.closePath(); c.moveTo(0, 13); c.lineTo(0, 34);
    });
    shape(c, "#857576", () => {
      c.moveTo(-13, 12); c.lineTo(0, 3); c.lineTo(13, 12);
    });
  }
  c.restore();
}

function cover(c, e, region) {
  const h = e.h ?? 64;
  if (["city", "bridge", "station", "observatory", "home"].includes(region) && e.variant !== "grass") {
    for (let x = 7; x < e.w - 8; x += 38) {
      const height = h - ((x * 7) % 18);
      const gradient = c.createLinearGradient(x, 0, x + 34, 0);
      gradient.addColorStop(0, "#4e596c");
      gradient.addColorStop(1, "#222339");
      c.fillStyle = gradient;
      c.fillRect(x, -height, 29, height);
      c.fillStyle = "#798390";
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
    shape(c, x % 3 ? "#253c40" : "#42615a", () => {
      c.moveTo(x - 5, 2); c.quadraticCurveTo(x - 4, -height * 0.68, x + lean, -height);
      c.quadraticCurveTo(x + 4, -height * 0.5, x + 5, 2);
    });
    if (x % 3 === 1) ellipse(c, x + lean, -height, 1.45, 4.1, "#789089");
  }
}

function rideCables(c, e) {
  const start = e.startX, end = start + (e.range ?? 280), y = e.startY;
  for (const x of [start, end]) {
    plank(c, x - 49, y - 155, 11, 160, "#46535d");
    plank(c, x - 54, y - 158, 66, 8, "#6a6669");
    stroke(c, "#57727c", 2, () => { c.moveTo(x - 47, y - 102); c.lineTo(x + 4, y - 154); });
  }
  stroke(c, "#222838", 4, () => {
    c.moveTo(start, y - 154); c.quadraticCurveTo((start + end) / 2, y - 127, end, y - 154);
  });
  stroke(c, "#899b9a", 1, () => {
    c.moveTo(start, y - 155); c.quadraticCurveTo((start + end) / 2, y - 128, end, y - 155);
  });
}

function basket(c, e, t) {
  const half = e.w / 2;
  const lean = Math.sin((e.phase ?? 0) * Math.PI * 2) * 10;
  const trolleyY = e.startY - 151 + 15 * Math.sin((e.phase ?? 0) * Math.PI) ** 2 - e.y;
  stroke(c, "#b9a084", 2.5, () => {
    c.moveTo(-half + 4, 0); c.lineTo(lean, trolleyY); c.lineTo(half - 4, 0);
  });
  ellipse(c, lean, trolleyY, 8, 8, "#2a2734");
  ellipse(c, lean, trolleyY, 4, 4, "#a49381");
  shape(c, "#3d323b", () => {
    c.moveTo(-half, 0); c.lineTo(half, 0); c.lineTo(half - 11, 25);
    c.quadraticCurveTo(0, 31, -half + 11, 25);
  });
  for (let x = -half + 11; x < half - 8; x += 9) {
    stroke(c, "#817061", 1.3, () => { c.moveTo(x, 1); c.lineTo(x * 0.8, 24); });
  }
  for (const y of [5, 11, 17, 22]) {
    stroke(c, "rgba(213,169,112,.48)", 1, () => {
      c.moveTo(-half + y * 0.43, y); c.quadraticCurveTo(0, y + 7, half - y * 0.43, y);
    });
  }
  plank(c, -half, 0, e.w, 5, "#a19175");
  ellipse(c, half - 9, 6, 2.1, 2.1, Math.sin(t * 2) > 0 ? gold : woodLight);
}

function boat(c, e, t) {
  const half = e.w / 2;
  for (let i = 0; i < 4; i++) {
    const dx = (Math.sin(t * 1.4 + i * 6) * 0.5 + 0.5) * 38;
    stroke(c, "rgba(145,216,222,.3)", 1, () => {
      c.moveTo(-half - dx, 22 + i * 6);
      c.quadraticCurveTo(0, 31 + i * 6, half + dx, 22 + i * 6);
    });
  }
  const g = c.createLinearGradient(0, 0, 0, 29);
  g.addColorStop(0, "#7b6c66"); g.addColorStop(0.65, "#3b414e"); g.addColorStop(1, "#202b3d");
  shape(c, g, () => {
    c.moveTo(-half - 8, -6); c.quadraticCurveTo(-half * 0.7, 3, 0, 0);
    c.quadraticCurveTo(half * 0.7, 3, half + 8, -6);
    c.quadraticCurveTo(half - 13, 28, half - 27, 30);
    c.lineTo(-half + 26, 30); c.quadraticCurveTo(-half + 7, 26, -half - 8, -6);
  });
  for (const y of [8, 16, 23])
    stroke(c, "rgba(139,178,180,.34)", 1, () => {
      c.moveTo(-half + y * 0.70, y); c.quadraticCurveTo(0, y + 5, half - y * 0.70, y);
    });
  plank(c, -half + 3, 0, e.w - 6, 5, "#839088");
  stroke(c, "#ac9d80", 3, () => { c.moveTo(-half + 18, -14); c.lineTo(-half + 39, 38); });
  pool(c, half - 14, -10, 30, "rgba(245,193,118,.26)");
  ellipse(c, half - 14, -10, 2.6, 4.7, gold);
}

function crow(c, e, t) {
  c.translate((e.patrolX ?? e.x) - e.x, (e.patrolY ?? e.y - 111) - e.y);
  const dir = e.dir ?? 1;
  const flap = Math.sin(t * 8 + e.x) * (e.alert > 0.18 ? 20 : 13);
  c.scale(dir, 1);
  shape(c, "#101428", () => {
    c.moveTo(-9, 7); c.bezierCurveTo(-10, -8, 8, -15, 17, -9);
    c.quadraticCurveTo(24, -10, 24, -4); c.lineTo(33, -2);
    c.lineTo(22, 2); c.quadraticCurveTo(11, 13, -4, 12);
    c.lineTo(-23, 18); c.lineTo(-17, 8); c.lineTo(-27, 9);
  });
  shape(c, "#25304a", () => {
    c.moveTo(12, 4); c.quadraticCurveTo(-1, -9, -18, -14 - flap);
    c.quadraticCurveTo(-34, -13 - flap, -47, -1 - flap);
    c.lineTo(-37, 1 - flap); c.lineTo(-40, 6 - flap);
    c.lineTo(-28, 5 - flap); c.quadraticCurveTo(-21, 10, 0, 10);
  });
  stroke(c, "rgba(160,172,212,.45)", 1, () => {
    c.moveTo(-45, -1 - flap); c.quadraticCurveTo(-20, -23 - flap, 5, 0);
  });
  if (e.alert > 0.18) {
    pool(c, 21, -6, 17, "rgba(255,147,98,.37)");
    stroke(c, gold, 1.7, () => c.arc(6, -4, 37, -2.95, -2.95 + 2.77 * e.alert));
  }
  ellipse(c, 21, -6, 1.6, 1.55, e.alert > 0.18 ? "#ffe0a2" : e.active ? "#8fafd1" : "#ba9f8d");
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

function kitten(c, e, t) {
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
  s.fillStyle = "#f3e5d0";
  s.fillRect(0, 0, w, h);
  s.restore();
  pool(c, 0, -13, 34, "rgba(255,222,168,.14)");
  c.save();
  c.globalAlpha *= 0.9;
  c.drawImage(kittenSurface, -x, -y, w, h);
  c.restore();
  if (e.waiting || !e.active) {
    const alpha = (1 + Math.sin(t * 4)) / 2;
    ellipse(c, (e.dir || 1) * 21, -35 - alpha * 6, 1.3, 1.3, `rgba(246,212,159,${0.27 + alpha * 0.6})`);
  }
}

function guardian(c, e, t) {
  const lit = e.active, blink = Math.sin(t * 0.76) > 0.996;
  const body = c.createLinearGradient(-86, -160, 88, 52);
  body.addColorStop(0, lit ? "#4c6588" : "#384763");
  body.addColorStop(0.6, lit ? "#34465d" : "#253449");
  body.addColorStop(1, "#192638");
  if (lit) pool(c, 0, -64, 188, "rgba(125,179,231,.24)");
  shape(c, body, () => {
    c.moveTo(-121, 11); c.bezierCurveTo(-128, -36, -106, -73, -77, -78);
    c.bezierCurveTo(-66, -112, -46, -137, -30, -141);
    c.lineTo(-28, -204); c.lineTo(6, -169); c.quadraticCurveTo(24, -178, 45, -163);
    c.lineTo(82, -195); c.lineTo(76, -146); c.bezierCurveTo(105, -138, 108, -96, 83, -81);
    c.bezierCurveTo(113, -52, 110, -15, 132, 12); c.closePath();
  });
  stroke(c, lit ? "rgba(184,216,242,.5)" : "rgba(118,147,174,.48)", 2, () => {
    c.moveTo(-121, 10); c.bezierCurveTo(-128, -36, -106, -73, -77, -78);
    c.bezierCurveTo(-66, -112, -46, -137, -30, -141);
    c.lineTo(-28, -204); c.lineTo(6, -169); c.quadraticCurveTo(24, -178, 45, -163);
    c.lineTo(82, -195); c.lineTo(76, -146);
  });
  stroke(c, "#1b293c", 12, () => {
    c.moveTo(-77, -33); c.bezierCurveTo(-190, 18, -180, -86, -139, -71);
  });
  stroke(c, "rgba(127,151,177,.47)", 1.2, () => {
    c.moveTo(-77, -36); c.bezierCurveTo(-180, 8, -179, -83, -139, -72);
    c.moveTo(-72, -8); c.bezierCurveTo(-26, -62, -45, -99, -13, -130);
    c.moveTo(42, -80); c.lineTo(39, -55); c.lineTo(64, -35); c.lineTo(63, -12);
    c.moveTo(-9, -142); c.lineTo(9, -155); c.lineTo(38, -146);
    c.moveTo(54, -144); c.lineTo(63, -161); c.lineTo(72, -167);
  });
  for (const [x, y] of [[15, -119], [63, -122]]) {
    if (lit) pool(c, x, y, 33, "rgba(199,226,255,.32)");
    stroke(c, lit ? "#def4ff" : "#859fb0", lit ? 2.7 : 1.6, () => {
      c.moveTo(x - 8, y); c.quadraticCurveTo(x, y + (lit && !blink ? -8 : 5), x + 8, y);
    });
  }
  stroke(c, "rgba(171,201,220,.45)", 1.1, () => {
    c.moveTo(53, -101); c.lineTo(61, -99); c.lineTo(57, -92);
    c.moveTo(28, -98); c.quadraticCurveTo(5, -102, -7, -96);
    c.moveTo(30, -92); c.quadraticCurveTo(8, -96, -2, -88);
    c.moveTo(68, -99); c.quadraticCurveTo(81, -108, 104, -104);
    c.moveTo(69, -93); c.quadraticCurveTo(92, -98, 104, -94);
  });
}

function gale(c, e, t) {
  if (!e.active) return;
  const w = e.w, h = e.h ?? 155;
  for (let i = 0; i < Math.min(20, w / 21); i++) {
    const reverse = (e.force ?? -550) < 0 ? -1 : 1;
    const x = ((i * 87 + t * 225 * reverse) % w + w) % w;
    const y = -(i * 73 % h) + Math.sin(t * 1.9 + i * 8) * 6;
    const alpha = 0.2 * Math.sin(Math.PI * x / w);
    stroke(c, `rgba(190,216,231,${alpha})`, i % 4 === 0 ? 1.2 : 0.75, () => {
      c.moveTo(x, y); c.quadraticCurveTo(x + reverse * 21, y - 8, x + reverse * 41, y - 2);
    });
  }
}

function fragile(c, e, t) {
  const w = e.w ?? 120;
  const y = e.active ? Math.min(120, (3.3 - e.timer) ** 2 * 125) : 0;
  c.globalAlpha *= e.active ? clamp((e.timer - 2.65) * 1.7, 0, 1) : 1;
  for (let x = 0; x < w; x += 27) {
    const shake = Math.sin(x * 0.43 + t * 55) * e.progress * 2.8;
    const width = Math.min(26, w - x);
    c.save(); c.translate(x, y + shake);
    c.rotate(e.active ? (x % 5 - 2) * y * 0.008 : shake * 0.008);
    plank(c, 0, 0, width, 11, "#716660");
    if (width > 12) bolts(c, 3, 5, width - 7);
    stroke(c, "#282b37", 1.1, () => {
      c.moveTo(width * 0.66, 0); c.lineTo(width * 0.41, 5);
      c.lineTo(width * 0.59, 7); c.lineTo(width * 0.38, 11);
    });
    c.restore();
  }
}

function beam(c, e, t) {
  c.translate(0, Math.sin(t * 44) * e.progress * 2);
  c.save();
  c.globalAlpha *= 0.76;
  plank(c, 0, 0, e.w, 13, "#7c7275");
  c.restore();
  for (const x of [5, e.w - 7]) {
    c.fillStyle = "#9c9a9d";
    c.fillRect(x, -1, 3, 16);
  }
  if (e.progress > 0) gale(c, { ...e, active: true, h: 44 }, t);
}

function flood(c, e, t) {
  const { w } = e;
  const y = (e.waterY ?? e.y + (e.h ?? 126)) - e.y;
  const g = c.createLinearGradient(0, y, 0, y + 93);
  g.addColorStop(0, "rgba(56,131,164,.6)"); g.addColorStop(1, "rgba(12,47,83,.19)");
  shape(c, g, () => {
    c.moveTo(0, y + Math.sin(t * 3) * 2.5);
    for (let i = 9; i < w; i += 9) c.lineTo(i, y + Math.sin(t * 3 + i * 0.049) * 2.5);
    c.lineTo(w, y); c.lineTo(w, y + 176); c.lineTo(0, y + 176);
  });
  for (let i = 0; i < Math.min(30, w / 17); i++) {
    const x = (i * 137 + t * 23) % w;
    const depth = (i * 29 % 80) * 0.7;
    stroke(c, `rgba(140,224,234,${0.42 - depth / 200})`, depth < 8 ? 1.6 : 1, () => {
      c.moveTo(x - 8, y + depth); c.lineTo(Math.min(w, x + 19 + depth * 0.4), y + depth - 1);
    });
  }
  for (const x of [3, w - 3]) {
    stroke(c, "#526d83", 2, () => { c.moveTo(x, -19); c.lineTo(x, y + 29); });
    ellipse(c, x, -20, 3.2, 3.9, e.warning || e.active ? gold : "#759ba5");
    if (e.warning) pool(c, x, -20, 21, "rgba(241,182,117,.28)");
  }
}

function train(c, e, t) {
  const w = e.w;
  stroke(c, "#9b8e9b", 2, () => {
    c.moveTo(-10, 4); c.lineTo(w + 12, 4); c.moveTo(-10, 12); c.lineTo(w + 12, 12);
  });
  for (let x = 0; x < w; x += 17) plank(c, x, 2, 7, 15, "#514658");
  if (!e.active) return;
  const length = e.length ?? 196;
  const x = e.trainX - e.x;
  c.save();
  c.beginPath(); c.rect(-36, -107, w + 72, 131); c.clip();
  c.translate(x, 0);
  const g = c.createLinearGradient(0, -69, 0, 0);
  g.addColorStop(0, "#505068"); g.addColorStop(1, "#272939");
  shape(c, g, () => {
    c.moveTo(0, -62); c.lineTo(length - 22, -62); c.quadraticCurveTo(length + 4, -58, length, -22);
    c.lineTo(length, -1); c.lineTo(0, -1);
  });
  for (let a = 9; a < length - 17; a += 32) {
    c.fillStyle = "#232334"; c.fillRect(a, -50, 25, 30);
    c.fillStyle = "#d5a77e"; c.fillRect(a + 3, -46, 19, 21);
    c.fillStyle = "#655266"; c.fillRect(a + 12, -46, 1.7, 21);
  }
  for (let a = 19; a < length; a += 33) ellipse(c, a, 1, 9, 9, "#202438");
  pool(c, length - 7, -13, 49, "rgba(255,205,149,.4)");
  ellipse(c, length - 7, -13, 4, 4, gold);
  c.restore();
}

function signals(c, e, t) {
  const count = Math.max(1, Math.ceil(e.w / 360));
  for (let i = 0; i <= count; i++) {
    const x = e.w * i / count;
    stroke(c, "#6f7a8a", 3, () => { c.moveTo(x, 0); c.lineTo(x, -44); });
    ellipse(c, x, -47, 6, 8, ink);
    const red = e.active || (e.warning && Math.sin(t * 21) > -0.3);
    pool(c, x, -47, 24, red ? "rgba(255,118,92,.42)" : "rgba(147,204,182,.24)");
    ellipse(c, x, -47, 3, 3.25, red ? "#ff9d81" : "#97bdac");
  }
}

function doorway(c, w, open, h = 70) {
  c.fillStyle = ink;
  c.fillRect(0, -h, w, h);
  if (open) pool(c, w / 2, -h * 0.45, 58, "rgba(239,197,122,.24)");
  stroke(c, open ? "#b6a089" : "#758394", 3, () => {
    c.moveTo(0, 0); c.lineTo(0, -h + 10); c.quadraticCurveTo(w / 2, -h - 9, w, -h + 10);
    c.lineTo(w, 0);
  });
  if (!open) {
    for (let x = 5; x < w; x += 11) plank(c, x, -h + 12, 3, h - 12, "#666371");
    ellipse(c, w / 2, -27, 5, 5, gold);
  }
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

export function drawAdventureBackground(c, view, state) {
  forVisible(c, view, state, (e, t, adventure) => {
    switch (e.type) {
      case "guardian": guardian(c, e, t); break;
      case "cover": cover(c, e, adventure.stage.region); break;
      case "basket":
        c.translate(-e.x, -e.y);
        rideCables(c, e);
        break;
      case "flood": flood(c, e, t); break;
      case "train": train(c, e, t); break;
    }
  });
  const adventure = state.adventure;
  if (!adventure) return;
  const moonlight = new Set(adventure.entities
    .filter(({ type, active }) => type === "guardian" && active)
    .map((entity) => entity.controls ?? entity.switch ?? entity.id));
  if (!moonlight.size) return;
  const camera = view.camera;
  c.save();
  c.translate(-camera.x, -camera.y);
  for (const surface of adventure.stage.platforms) {
    const { x, y, w } = surface;
    if (!moonlight.has(surface.requires) || x + w < camera.x - 100
      || x > camera.x + view.w + 100) continue;
    const light = c.createLinearGradient(0, y - 10, 0, y + 26);
    light.addColorStop(0, "transparent"); light.addColorStop(0.27, "rgba(184,229,255,.52)");
    light.addColorStop(1, "transparent");
    c.fillStyle = light;
    c.fillRect(x, y - 10, w, 36);
    const t = adventure.time;
    for (let i = 1; i < w; i += 29) {
      const raised = Math.sin(i * 5 + t * 1.5) * 5;
      ellipse(c, x + i, y - 6 - raised, 1.5, 1, "rgba(217,243,255,.52)");
    }
  }
  c.restore();
}

export function drawAdventure(c, view, state) {
  const nearby = state.player && state.adventure?.nearby(state.player);
  forVisible(c, view, state, (e, t, adventure) => {
    if (e === nearby && e.type !== "kitten") {
      const alpha = 0.1 + (0.5 + 0.5 * Math.sin(t * 3.2)) * 0.06;
      ellipse(c, 0, 0, 27, 4.5, `rgba(246,199,139,${alpha})`);
    }
    switch (e.type) {
      case "crate": crate(c, e); break;
      case "plate": plate(c, e); break;
      case "rope": rope(c, e, adventure); break;
      case "bell":
      case "lantern": lamp(c, e, adventure.switches.has(e.controls ?? e.switch ?? e.id), t); break;
      case "basket": basket(c, e, t); break;
      case "boat": boat(c, e, t); break;
      case "crow": crow(c, e, t); break;
      case "kitten":
        c.globalAlpha *= e.opacity ?? 1;
        c.scale(1-(e.homeDepth??0)*.6,1-(e.homeDepth??0)*.08);
        kitten(c, e, t); break;
      case "fragile": fragile(c, e, t); break;
      case "wind": gale(c, e, t); break;
      case "beam": beam(c, e, t); break;
      case "train": signals(c, e, t); break;
      case "gate": doorway(c, e.w, e.active, Math.min(105, e.h ?? 70)); break;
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
    stroke(c, `rgba(232,227,201,${(1 - age / 0.45) * 0.42})`, 1.3, () => {
      c.arc(0, 0, radius, -2.35, -0.75);
    });
  }
  c.restore();
}
