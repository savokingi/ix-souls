import { clamp, lerp, mixColor, random, smooth } from "./math.js";

const rgb = (color) => `rgb(${color})`;
const haze = (color, opacity) => `rgba(${color},${opacity})`;
const softLayers = new Map();

function softLayer(key, width, height, paint) {
  let buffer = softLayers.get(key);
  if (buffer) {
    softLayers.delete(key);
  } else {
    buffer = document.createElement("canvas");
    buffer.width = width;
    buffer.height = height;
    paint(buffer.getContext("2d"));
    if (softLayers.size >= 18) softLayers.delete(softLayers.keys().next().value);
  }
  softLayers.set(key, buffer);
  return buffer;
}

export function drawSky(c, view, p, region, stars, reduced) {
  const { w, h, camera, time } = view;
  const key = `sky|${p.top}|${p.mid}|${p.bottom}|${p.air}|${region}|${w}|${h}`;
  const backdrop = softLayer(key, 320, 192, (g) => {
    g.scale(320 / w, 192 / h);
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, rgb(p.top));
    sky.addColorStop(.58, rgb(p.mid));
    sky.addColorStop(1, rgb(p.bottom));
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    const x = w * (region === "bridge" ? .33 : .56);
    const y = h * (region === "forest" ? .21 : .41);
    const radius = Math.max(w * .65, h * .65);
    const light = g.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, haze(p.air, .42));
    light.addColorStop(.56, haze(p.air, .14));
    light.addColorStop(1, haze(p.air, 0));
    g.fillStyle = light;
    g.fillRect(0, 0, w, h);
  });
  c.drawImage(backdrop, 0, 0, w, h);

  if (["city", "home", "observatory", "station"].includes(region)) {
    for (const star of stars) {
      const x = ((star.x - camera.x * .045) % 2200 + 2200) % 2200;
      if (x > w || star.y > h * .53) continue;
      const alpha = star.opacity * (reduced ? .52 : .5 + .13 * Math.sin(star.phase + time * .6));
      c.fillStyle = haze(p.light, alpha);
      c.beginPath();
      c.arc(x, star.y - camera.y * .04, star.radius * .7, 0, Math.PI * 2);
      c.fill();
    }
  }
}

export function drawSceneText(c, { w, h, camera, zoom = 1 }, state, p, reduced) {
  const memory = state.memoryCaption;
  const remaining = memory ? memory.until - state.elapsed : 0;
  if (!state.menu && !(state.chapterTimer > 0) && remaining <= 0) return;
  c.save();
  c.textBaseline = "alphabetic";
  c.textAlign = "left";
  const x = w * .1;
  if (state.menu) {
    const anchor = w * .67;
    c.translate(anchor, 552);
    c.scale(1 / zoom, 1 / zoom);
    c.translate(-anchor, -552);
    c.font = `400 ${Math.min(100, w * .148)}px Georgia, serif`;
    c.fillStyle = haze(p.light, .46);
    c.fillText("IX SOULS", x, h * .245, w * .77);
    c.font = `400 ${clamp(w * .018, 19, 25)}px Georgia, serif`;
    c.fillStyle = haze(p.light, .36);
    c.fillText("Дорога к тёплому окну", x + 3, h * .294, w * .75);
  } else if (remaining > 0) {
    const size = clamp(w * .028, 25, 38);
    const left = clamp(memory.x - camera.x - w * .15, x, w * .29);
    const y = clamp(memory.y - camera.y - 145, h * .24, h * .39);
    const max = w * .61;
    c.font = `400 ${size}px Georgia, serif`;
    c.fillStyle = haze(p.light, .49 * (reduced ? 1 : smooth(0, .9, remaining)));
    let line = "", offset = 0;
    for (const word of memory.text.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && c.measureText(next).width > max) {
        c.fillText(line, left, y + offset, max);
        line = word;
        offset += size * 1.15;
      } else {
        line = next;
      }
    }
    c.fillText(line, left, y + offset, max);
  } else {
    const drift = reduced ? 0 : (camera.x - (state.chapterCameraX ?? camera.x)) * .34;
    const alpha = .38 * (reduced ? 1 : smooth(0, 1.15, state.chapterTimer));
    const y = h * .245 - (reduced ? 0 : camera.y * .11);
    c.font = `400 ${clamp(w * .054, 32, 64)}px Georgia, serif`;
    c.fillStyle = haze(p.light, alpha);
    c.fillText(state.chapterTitle ?? state.level.title, x - drift, y, w * .77);
  }
  c.restore();
}

export function drawLowFog(c, view, p, depth, reduced) {
  const { w, h, time, camera } = view;
  const drift = reduced ? 0 : Math.sin(time * .135 + depth * 2) * w * .095;
  const x = w * (.38 + depth * .13) + drift;
  const y = h * (.56 + depth * .062) - camera.y * .12;
  const radius = Math.max(300, w * .75);
  const key = `fog|${p.air}|${depth}|${radius}`;
  const fogLayer = softLayer(key, 192, 192, (g) => {
    const fog = g.createRadialGradient(96, 96, 16 * 96 / radius, 96, 96, 96);
    fog.addColorStop(0, haze(p.air, depth === 0 ? .28 : .13));
    fog.addColorStop(.53, haze(p.air, .075));
    fog.addColorStop(1, haze(p.air, 0));
    g.fillStyle = fog;
    g.fillRect(0, 0, 192, 192);
  });
  c.drawImage(fogLayer, x - radius, y - radius * .3, radius * 2, radius * .6);
}

export function drawAqueduct(c, view, p, far, seed) {
  const { w, camera, time } = view;
  const factor = far ? .19 : .48;
  const scroll = camera.x * factor;
  const width = far ? 298 : 421;
  const slope = far ? -.115 : .128;
  const offset = seed % 320;
  const top = far ? 190 : 371;
  const thickness = far ? 38 : 56;
  const deckY = (x) => top + (x - scroll - w * .42) * slope - camera.y * factor
    + 19 * Math.sin((x + offset) * .0014);
  const first = Math.floor((scroll - offset) / width) - 1;
  const last = Math.ceil((scroll + w - offset) / width);
  const ink = c.createLinearGradient(0, 95, 0, 760);
  ink.addColorStop(0, mixColor(p.far, p.near, far ? .04 : .52));
  ink.addColorStop(1, mixColor(p.far, p.near, far ? .39 : .83));
  c.save();
  c.translate(-scroll, 0);
  for (let i = first; i <= last; i++) {
    const x = i * width + offset;
    const right = x + width;
    const y = deckY(x), endY = deckY(right);
    const r = random(seed + i * 701);
    const opening = r();
    c.fillStyle = ink;
    c.beginPath();
    if (far && opening < .15) {
      c.moveTo(x, y + 34);
      c.lineTo(x + width * .12, y + 66);
      c.lineTo(x + width * .18, 1100);
      c.lineTo(x, 1100);
    } else {
      const a = x + width * (.13 + opening * .035);
      const b = right - width * .14;
      const shoulder = thickness + (far ? 63 : 108);
      c.moveTo(x, y);
      c.lineTo(right + 1, endY);
      c.lineTo(right + 1, 1100);
      c.lineTo(b + 12, 1100);
      c.lineTo(b, deckY(b) + shoulder);
      c.bezierCurveTo(b - 7, deckY(b) + thickness - 10,
        a + 8, deckY(a) + thickness - 10, a, deckY(a) + shoulder);
      c.lineTo(a - 12, 1100);
      c.lineTo(x, 1100);
    }
    c.closePath();
    c.fill();

    if (!far && opening > .2) {
      const a = x + width * (.21 + r() * .14);
      const b = a + 64 + r() * 137;
      const sag = 39 + r() * 104;
      const sway = time ? Math.sin(time * .72 + i) * 2.2 : 0;
      c.strokeStyle = mixColor(p.far, p.near, .86);
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(a, deckY(a) + thickness - 3);
      c.bezierCurveTo(a + 16 + sway, deckY(a) + thickness + sag,
        b - 21 + sway, deckY(b) + thickness + sag, b, deckY(b) + thickness - 6);
      c.stroke();
    }
  }
  c.restore();
}

export const forestClearing = (level) => level.checkpoints[1]?.x ?? level.spawn.x;

export function drawForestWatcher(c, view, p, clearing, phase, reduced) {
  const { w, camera, time } = view;
  const x = w * .575 + (clearing - w * .36 - camera.x) * .48;
  if (x < -180 || x > w + 180) return;
  const y = 309 - camera.y * .28 + (reduced ? 0 : Math.sin(time * .65) * 2.5);
  c.save();
  c.translate(x, y);
  c.scale(clamp(w / 1120, .63, 1.12), clamp(w / 1120, .63, 1.12));
  const body = c.createLinearGradient(0, -145, 0, 295);
  body.addColorStop(0, haze(p.near, .33));
  body.addColorStop(.6, haze(p.near, .48));
  body.addColorStop(1, haze(p.near, 0));
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(-145, 253);
  c.bezierCurveTo(-146, 117, -108, 27, -77, 7);
  c.quadraticCurveTo(-92, -44, -80, -130);
  c.quadraticCurveTo(-48, -113, -24, -77);
  c.quadraticCurveTo(8, -87, 42, -69);
  c.quadraticCurveTo(71, -103, 105, -112);
  c.quadraticCurveTo(103, -24, 80, 14);
  c.bezierCurveTo(140, 62, 167, 162, 193, 258);
  c.closePath();
  c.fill();
  const blink = !reduced && (time + phase) % 9.2 > 9.04;
  for (const [ex, ey, tilt] of [[-45, -30, .31], [51, -24, -.25]]) {
    const glow = c.createRadialGradient(ex, ey, 0, ex, ey, 64);
    glow.addColorStop(0, haze(p.light, .2));
    glow.addColorStop(1, haze(p.light, 0));
    c.fillStyle = glow;
    c.fillRect(ex - 64, ey - 64, 128, 128);
    c.fillStyle = haze(p.light, .66);
    c.beginPath();
    c.ellipse(ex, ey, 13, blink ? 1.35 : 5.2, tilt, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

export function drawForestLayer(c, view, p, layer, depth, seed, playerX, reduced) {
  const { w, camera, time } = view;
  const near = depth === 5;
  const offset = seed % 4300;
  const scroll = (camera.x + offset) * layer.factor;
  const base = 760 + depth * 31 - camera.y * layer.factor;
  const tone = [.06, .23, .42, .62, .83, 1][depth];
  const ink = c.createLinearGradient(0, 0, 0, view.h);
  ink.addColorStop(0, mixColor(p.far, p.near, tone));
  ink.addColorStop(1, mixColor(p.far, p.near, lerp(tone, 1, .2)));
  c.save();
  c.translate(-scroll, 0);
  if (depth === 2 || depth === 4) {
    c.fillStyle = ink;
    c.beginPath();
    c.moveTo(scroll - 120, base);
    for (let x = scroll - 120; x <= scroll + w + 140; x += 38) {
      const y = base - 225 + Math.sin(x * .0025 + depth) * 64 + Math.sin(x * .007 - depth) * 18;
      c.lineTo(x, y);
    }
    c.lineTo(scroll + w + 140, base + 250);
    c.lineTo(scroll - 120, base + 250);
    c.closePath();
    c.fill();
  }
  const layerTrunks = near ? null : new Path2D();
  const layerBranches = near ? null : new Path2D();
  c.fillStyle = ink;
  c.strokeStyle = ink;
  c.lineWidth = .65 + depth * .24;
  for (const tr of layer.items) {
    if (tr.x < scroll - 180 || tr.x > scroll + w + 180) continue;
    const r = random(tr.seed);
    if (r() < (near ? .42 : .12)) continue;
    const x = tr.x;
    const width = tr.w * (near ? 1.65 : .68 + r() * .75);
    const top = base - tr.h - 180;
    const lean = tr.tilt * (near ? 1450 : 930);
    if (near) c.globalAlpha = lerp(.24, .97, smooth(56, 187, Math.abs(x - scroll - playerX)));
    const trunk = layerTrunks ?? new Path2D();
    const branches = layerBranches ?? new Path2D();
    trunk.moveTo(x - width * .88, base);
    trunk.bezierCurveTo(x - width * .5, base - 170, x - width * .6 + lean, top + 305, x - width * .29 + lean, top);
    trunk.lineTo(x + width * .23 + lean, top);
    trunk.bezierCurveTo(x + width * .43 + lean, top + 310, x + width * .34, base - 160, x + width * .93, base);
    trunk.closePath();
    for (let j = 0; j < (depth < 2 || near ? 3 : 5); j++) {
      const y = 10 + r() * 500 - camera.y * layer.factor;
      const side = r() > .5 ? 1 : -1;
      const length = (19 + r() * (depth < 2 ? 75 : 126)) * side;
      const sway = reduced ? 0 : Math.sin(time * .9 + j + tr.seed) * (depth * .55 + .5);
      const origin = x + lean * .35;
      branches.moveTo(origin, y);
      branches.quadraticCurveTo(origin + length * .56, y + 13, origin + length, y - 16 + sway);
      if (depth > 1 && j % 2 === 0) {
        branches.moveTo(origin + length * .62, y + 3);
        branches.quadraticCurveTo(origin + length * .68, y - 7, origin + length * .77, y - 23 + sway * .8);
      }
    }
    if (near) {
      c.fill(trunk);
      c.stroke(branches);
    }
  }
  if (!near) {
    c.globalAlpha = 1;
    c.fill(layerTrunks);
    c.stroke(layerBranches);
  }
  c.restore();
}
