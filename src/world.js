import { clamp, lerp, smooth, random, mixColor } from "./math.js";
import { regionWeights, regionAt, scenerySpans, REGIONS } from "./level.js";
import { EnvironmentRenderer } from "./environment.js";
import { MaterialTextures } from "./textures.js";

const PALETTES = {
  city: { top: [8, 20, 46], mid: [36, 73, 113], bottom: [97, 122, 142], far: [40, 65, 87], near: [10, 19, 32] },
  bridge: { top: [49, 28, 48], mid: [157, 72, 54], bottom: [218, 147, 95], far: [113, 64, 59], near: [32, 25, 34] },
  forest: { top: [5, 23, 45], mid: [17, 61, 83], bottom: [54, 105, 117], far: [22, 61, 76], near: [7, 23, 31] },
  canal: { top: [12, 30, 52], mid: [37, 83, 106], bottom: [101, 140, 148], far: [38, 77, 93], near: [10, 27, 38] },
  garden: { top: [13, 35, 38], mid: [47, 85, 75], bottom: [137, 149, 109], far: [48, 77, 63], near: [13, 30, 27] },
  cave: { top: [5, 14, 29], mid: [14, 40, 57], bottom: [38, 89, 104], far: [19, 48, 65], near: [7, 18, 30] },
  observatory: { top: [14, 18, 43], mid: [52, 61, 101], bottom: [132, 125, 151], far: [58, 65, 96], near: [16, 23, 39] },
  harbor: { top: [12, 27, 44], mid: [47, 77, 93], bottom: [121, 141, 146], far: [43, 68, 80], near: [13, 26, 34] },
  station: { top: [24, 26, 39], mid: [78, 70, 77], bottom: [157, 125, 103], far: [70, 64, 71], near: [25, 25, 34] },
  home: { top: [26, 24, 49], mid: [91, 67, 91], bottom: [174, 123, 111], far: [69, 61, 83], near: [23, 23, 36] },
};
function palette(weights) {
  const out = {};
  for (const key of Object.keys(PALETTES.city)) {
    out[key] = [0, 0, 0];
    for (const region of Object.keys(weights))
      for (let i = 0; i < 3; i++) out[key][i] += PALETTES[region][key][i] * weights[region];
  }
  return out;
}
function fillPath(c, fn) {
  c.beginPath();
  fn(c);
  c.fill();
}

export class WorldRenderer {
  constructor() {
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.environment = new EnvironmentRenderer();
    this.materials = new MaterialTextures();
    this.layers = [];
    for (let i = 0; i < 5; i++) {
      const rng = random(914 + i * 71),
        items = [];
      let x = -1500;
      while (x < 32000) {
        const w = 60 + rng() * 110;
        items.push({
          x,
          w,
          h: 65 + rng() * 190,
          roof: rng(),
          windows: rng(),
          spire: rng(),
          seed: Math.floor(rng() * 10000),
        });
        x += w - 4;
      }
      this.layers.push({ factor: [0.09, 0.18, 0.32, 0.49, 0.68][i], items });
    }
    this.trees = [];
    for (let i = 0; i < 6; i++) {
      const rng = random(109 + i * 27),
        items = [];
      let x = -1500;
      while (x < 32000) {
        items.push({
          x,
          w:
            (i < 2 ? 5 : i < 4 ? 13 : 29) +
            rng() * (i < 2 ? 8 : i < 4 ? 16 : 37),
          h: 880 + rng() * 260,
          seed: Math.floor(rng() * 1000),
          tilt: (rng() - 0.5) * 0.035,
        });
        x +=
          i < 2
            ? 70 + rng() * 90
            : i < 4
              ? 135 + rng() * 120
              : 245 + rng() * 240;
      }
      this.trees.push({ factor: [0.1, 0.19, 0.3, 0.45, 0.65, 1.14][i], items });
    }
    const r = random(71);
    this.motes = Array.from({ length: 65 }, () => ({
      x: r() * 2400,
      y: r() * 760,
      s: 0.4 + r() * 1.2,
      speed: 2 + r() * 8,
      phase: r() * 7,
    }));
    this.scenes = Object.fromEntries(REGIONS.map((key) => {
      const weights = Object.fromEntries(REGIONS.map((region) => [region, Number(region === key)]));
      return [key, { weights, p: palette(weights) }];
    }));
  }
  draw(c, view, state) {
    // Standalone campaign stages use local coordinates and declare their biome.
    // The continuous route instead selects scenery by its world-space slices.
    this.activeRegion = !state.menu && this.scenes[state.level.region] ? state.level.region : null;
    const { w, h, camera, time } = view,
      weights = this.activeRegion ? this.scenes[this.activeRegion].weights : regionWeights(state.menu ? 0 : state.player.x),
      p = palette(weights),
      forest = weights.forest;
    this.weights = weights;
    this.p = p;
    this.forest = forest;
    this.playerScreenX = state.player.x - camera.x;
    this.guardianAnchor = this.activeRegion ? state.level.end * 0.35 : 5500;
    this.spans = this.activeRegion ? [{ key: this.activeRegion, left: 0, right: w }] : scenerySpans(camera.x, w);
    this.environment.sky(c, view, p, weights);
    for (const span of this.spans) {
      c.save();
      c.beginPath(); c.rect(span.left, 0, span.right - span.left, h); c.clip();
      this.scenery(c, view, state, span.key);
      c.restore();
    }
    // A narrow veil joins opaque locations without transparent architecture.
    for (const span of this.spans.slice(1)) {
      this.boundary(c, view, span.left, span.key);
      const mist = c.createLinearGradient(span.left - 62, 0, span.left + 62, 0);
      const rgb = p.mid.map(Math.round).join(",");
      mist.addColorStop(0, "rgba(" + rgb + ",0)");
      mist.addColorStop(0.5, "rgba(" + rgb + ",.34)");
      mist.addColorStop(1, "rgba(" + rgb + ",0)");
      c.fillStyle = mist; c.fillRect(span.left - 62, 0, 124, h);
    }
    c.save();
    c.translate(-camera.x, -camera.y);
    const reveal =
      state.mode === "awakening"
        ? smooth(1.7, 3.4, state.cinemaTime)
        : state.menu
          ? 0
          : 1;
    if (reveal < 1) {
      c.globalAlpha = 1 - reveal;
      this.platform(
        c,
        { id: 99, x: -1200, w: w + 2600, y: 552, type: "roof" },
        time,
        p,
      );
    }
    c.globalAlpha = reveal;
    if (reveal > 0)
      for (const s of state.level.platforms) {
        if (s.x + s.w < camera.x - 90 || s.x > camera.x + w + 90) continue;
        this.platform(c, s, time, this.scenes[this.activeRegion || regionAt(s.x + s.w / 2)].p, state.switches);
      }
    if (reveal > 0) {
      for (const cp of state.level.checkpoints)
        if (cp.x > camera.x - 100 && cp.x < camera.x + w + 100)
          this.lantern(c, cp.x, cp.y, time, cp.x <= state.checkpoint.x);
      for (const obj of state.level.interactions)
        if (obj.x > camera.x - 100 && obj.x < camera.x + w + 100)
          this.object(c, obj, time, state);
      for (const m of state.level.memories)
        if (
          !state.collected.has(m.id) &&
          m.x > camera.x - 50 &&
          m.x < camera.x + w + 50
        )
          this.memory(c, m, time);
    }
    if (reveal < 1) {
      c.globalAlpha = 1 - reveal;
      this.object(c, { kind: "home", x: 298, y: 552 }, time, state);
      this.pot(c, 45, 552);
    }
    c.globalAlpha = 1;
    for (const particle of state.particles) {
      c.globalAlpha = clamp(particle.life / particle.max, 0, 1);
      c.fillStyle = particle.color;
      c.beginPath();
      c.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    c.restore();
  }
  scenery(c, view, state, key) {
    const { p, weights } = this.scenes[key];
    for (let i = 0; i < 5; i++) {
      c.save();
      const factor = key === "forest" ? this.trees[i].factor : this.layers[i].factor;
      c.translate(-view.camera.x * factor, -view.camera.y * factor);
      if (key === "city" || key === "home") this.cityLayer(c, view, i, p);
      if (key === "bridge" && (i === 1 || i === 3)) this.arcades(c, view, i, p, 1);
      if (key === "forest") this.treeLayer(c, view, i, p);
      c.restore();
      // Home has its own city architecture, without another mountain scene.
      if (key !== "home") this.environment.layer(c, view, i, p, weights);
      if (key === "forest" && i === 1) this.guardian(c, view, 1, state);
      if (i < 3) {
        const mist = c.createLinearGradient(0, 310, 0, view.h);
        mist.addColorStop(0, "rgba(" + p.mid.map(Math.round) + ",0)");
        mist.addColorStop(1, "rgba(" + p.mid.map(Math.round) + ",.09)");
        c.fillStyle = mist; c.fillRect(0, 310, view.w, view.h - 310);
      }
    }
  }
  boundary(c, view, x, next) {
    c.save();
    const y = -view.camera.y * 0.68;
    c.translate(x, y);
    if (next === "forest") {
      // The first old tree forms the end of the aqueduct, hiding the scene cut.
      c.fillStyle = "#193a40";
      fillPath(c, () => {
        c.moveTo(-26, 960); c.quadraticCurveTo(-15, 520, -22, -50);
        c.lineTo(15, -50); c.quadraticCurveTo(10, 500, 33, 960); c.closePath();
      });
      c.save(); c.clip(); this.materials.fill(c, "bark", -35, -50, 75, 1010); c.restore();
      c.strokeStyle = "#244e4c"; c.lineWidth = 6;
      c.beginPath(); c.moveTo(0, 170); c.quadraticCurveTo(57, 134, 83, 87);
      c.moveTo(0, 275); c.quadraticCurveTo(-63, 225, -78, 195); c.stroke();
    } else if (next === "cave" || next === "observatory" || next === "harbor") {
      c.fillStyle = next === "harbor" ? "#263b46" : "#1c303f";
      fillPath(c, () => {
        c.moveTo(-30, 950); c.lineTo(-24, 580); c.lineTo(-37, 396);
        c.lineTo(-17, 246); c.lineTo(-24, 95); c.lineTo(-8, -20);
        c.lineTo(30, -20); c.lineTo(19, 186); c.lineTo(38, 330);
        c.lineTo(20, 490); c.lineTo(35, 950); c.closePath();
      });
      c.save(); c.clip(); this.materials.fill(c, "rock", -40, -20, 80, 980); c.restore();
      c.strokeStyle = "rgba(139,174,175,.22)"; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(-7, 45); c.lineTo(5, 147); c.lineTo(-4, 240);
      c.moveTo(8, 335); c.lineTo(-8, 405); c.lineTo(2, 530); c.stroke();
    } else {
      const top = next === "garden" ? 200 : next === "home" ? 270 : 310;
      c.fillStyle = next === "home" ? "#32303f" : "#2c4048";
      c.fillRect(-21, top, 42, 950 - top);
      this.materials.fill(c, next === "home" ? "brick" : "stone", -21, top, 42, 950 - top, 0.9);
      c.fillStyle = "#59666a"; c.fillRect(-27, top - 7, 54, 7);
      c.fillStyle = "#98a39a"; c.fillRect(-26, top - 8, 52, 1);
      if (next === "garden") {
        c.strokeStyle = "#59745c"; c.lineWidth = 2;
        c.beginPath(); c.moveTo(-8, 750); c.bezierCurveTo(17, 560, -23, 392, 3, 212); c.stroke();
        c.fillStyle = "#657e61";
        for (let j = 0; j < 19; j++) { c.beginPath(); c.ellipse(Math.sin(j * 0.7) * 10, 230 + j * 23, 8, 3.5, j * 0.8, 0, Math.PI * 2); c.fill(); }
      } else {
        c.fillStyle = "#26343e"; c.fillRect(-7, top - 37, 14, 29);
        c.fillStyle = "#c4b185"; c.fillRect(-3, top - 32, 6, 18);
        c.fillStyle = "#35434a"; c.fillRect(-10, top - 40, 20, 4);
      }
    }
    c.restore();
  }
  cityLayer(c, v, i, p) {
    const layer = this.layers[i], base = 466 + i * 40;
    const wall = mixColor(p.far, p.near, (i + 1) / 6);
    const roof = mixColor(p.far, p.near, (i + 1.6) / 6);
    const left = v.camera.x * layer.factor - 220, right = left + v.w + 440;
    for (const b of layer.items) {
      if (b.x + b.w < left || b.x > right) continue;
      const top = base - b.h * (0.5 + i * 0.1), ridge = top - 12 - b.roof * 27;
      const r = random(b.seed);
      c.fillStyle = wall; c.fillRect(b.x, top, b.w, 960 - top);
      if (i > 1) this.materials.fill(c, "brick", b.x + 1, top, b.w - 2, 960 - top, (i - 1) * 0.19);
      c.fillStyle = roof;
      fillPath(c, () => {
        c.moveTo(b.x - 4, top + 2);
        if (b.roof < 0.28) {
          c.lineTo(b.x + 4, ridge); c.lineTo(b.x + b.w - 4, ridge);
        } else if (b.roof < 0.65) c.lineTo(b.x + b.w * 0.46, ridge - 8);
        else {
          c.lineTo(b.x + b.w * 0.25, ridge); c.lineTo(b.x + b.w * 0.73, ridge);
        }
        c.lineTo(b.x + b.w + 4, top + 2); c.closePath();
      });
      if (i >= 3) {
        c.save(); c.clip(); this.materials.fill(c, "roof", b.x - 5, ridge - 10, b.w + 10, top - ridge + 14, 0.5); c.restore();
      }
      c.fillStyle = roof; c.fillRect(b.x - 4, top + 2, b.w + 8, 4);
      c.fillRect(b.x + b.w * 0.69, ridge - 13, 9, 23);
      c.fillRect(b.x + b.w * 0.69 - 2, ridge - 16, 13, 4);
      if (b.spire > 0.93) {
        fillPath(c, () => {
          c.moveTo(b.x + 19, top); c.lineTo(b.x + 19, ridge - 34);
          c.lineTo(b.x + 28, ridge - 59); c.lineTo(b.x + 37, ridge - 34);
          c.lineTo(b.x + 37, top); c.closePath();
        });
        c.fillRect(b.x + 27, ridge - 70, 1, 15);
      }
      if (i > 0) {
        const ww = i > 2 ? 7 : 4, wh = i > 2 ? 13 : 8;
        for (let yy = top + 20; yy < Math.min(base + 45, 720); yy += 28) {
          for (let xx = b.x + 13; xx < b.x + b.w - 10; xx += 22) {
            const lit = r() > 0.78;
            c.fillStyle = lit ? "rgba(233,182,115," + (0.17 + i * 0.085) + ")" : "rgba(132,168,186," + (0.025 + i * 0.018) + ")";
            c.fillRect(xx, yy, ww, wh);
            if (i > 2) {
              c.fillStyle = roof; c.fillRect(xx + 3, yy, 1, wh);
              c.fillRect(xx, yy + 5, ww, 1);
              c.fillStyle = "rgba(166,179,174,.15)"; c.fillRect(xx - 2, yy + wh + 1, ww + 4, 1.5);
              if (r() > 0.72) {
                c.fillStyle = roof; c.fillRect(xx - 4, yy, 2, wh + 1); c.fillRect(xx + ww + 2, yy, 2, wh + 1);
              }
            }
          }
        }
      }
      if (i >= 3) {
        c.strokeStyle = mixColor(p.far, p.near, 0.5); c.lineWidth = 1;
        c.beginPath(); c.moveTo(b.x + b.w - 5, top + 7); c.lineTo(b.x + b.w - 5, base + 52); c.stroke();
        c.strokeStyle = "rgba(173,190,192,.15)";
        c.beginPath(); c.moveTo(b.x - 3, top + 2); c.lineTo(b.x + b.w + 3, top + 2); c.stroke();
        for (let yy = top + 46; yy < base + 10; yy += 56) {
          c.fillStyle = "rgba(159,175,182,.07)"; c.fillRect(b.x + 1, yy, b.w - 2, 2);
        }
        if (b.windows > 0.78) {
          c.strokeStyle = roof; c.lineWidth = 1;
          c.beginPath(); c.moveTo(b.x - 12, top - 18); c.lineTo(b.x - 12, top + 10);
          c.moveTo(b.x - 22, top - 12); c.lineTo(b.x - 2, top - 12); c.stroke();
        }
      }
    }
    if (i === 4) {
      c.strokeStyle = mixColor(p.far, p.near, 0.88); c.lineWidth = 1.2;
      for (let x = Math.floor(left / 390) * 390; x < right; x += 390) {
        c.beginPath(); c.moveTo(x, 378); c.bezierCurveTo(x + 100, 433, x + 250, 433, x + 390, 390); c.stroke();
      }
    }
  }
  arcades(c, v, i, p, amount) {
    if (amount < 0.01) return;
    c.globalAlpha = amount;
    const f = this.layers[i].factor,
      left = v.camera.x * f - 500;
    const width = i === 1 ? 290 : 430,
      top = i === 1 ? 205 : 355,
      thick = i === 1 ? 31 : 47;
    const slope = i === 1 ? -0.1 : 0.11,
      center = 1500;
    const topAt = (x) => top + (x - center) * slope;
    const start = Math.floor(left / width) * width,
      end = left + v.w + width * 2;
    c.fillStyle = mixColor(p.far, p.near, i === 1 ? 0.15 : 0.52);
    fillPath(c, () => {
      c.moveTo(start, topAt(start));
      c.lineTo(end, topAt(end));
      c.lineTo(end, topAt(end) + thick);
      c.lineTo(start, topAt(start) + thick);
    });
    for (let x = start; x < end; x += width) {
      fillPath(c, () => {
        c.moveTo(x, topAt(x));
        c.lineTo(x, 1100);
        c.lineTo(x + width * 0.2, 1100);
        c.lineTo(x + width * 0.2, topAt(x + width * 0.2) + 155);
        c.bezierCurveTo(
          x + width * 0.2,
          topAt(x + width * 0.2) + 62,
          x + width * 0.85,
          topAt(x + width * 0.85) + 62,
          x + width * 0.85,
          topAt(x + width * 0.85) + 155,
        );
        c.lineTo(x + width * 0.85, 1100);
        c.lineTo(x + width, 1100);
        c.lineTo(x + width, topAt(x + width));
        c.closePath();
      });
      c.save(); c.clip();
      this.materials.fill(c, "stone", x, topAt(x) - 2, width, 1102 - topAt(x), i === 1 ? 0.36 : 0.8);
      c.restore();
      c.strokeStyle = mixColor(p.far, [187,161,126], i === 1 ? 0.12 : 0.25);
      c.lineWidth = i === 1 ? 5 : 10;
      c.beginPath();
      c.moveTo(x + width * 0.2, topAt(x + width * 0.2) + 175);
      c.lineTo(x + width * 0.2, topAt(x + width * 0.2) + 155);
      c.bezierCurveTo(x + width * 0.2, topAt(x + width * 0.2) + 62,
        x + width * 0.85, topAt(x + width * 0.85) + 62,
        x + width * 0.85, topAt(x + width * 0.85) + 155);
      c.stroke();
      c.fillStyle = mixColor(p.far, p.near, i === 1 ? 0.15 : 0.52);
      fillPath(c, () => { c.moveTo(x, topAt(x) - 3); c.lineTo(x + width, topAt(x + width) - 3);
        c.lineTo(x + width, topAt(x + width) + 2); c.lineTo(x, topAt(x) + 2); c.closePath(); });
      if (i === 3) {
        c.strokeStyle = mixColor(p.far, p.near, 0.8);
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(x + 30, topAt(x + 30) + thick);
        c.bezierCurveTo(
          x + 50,
          topAt(x + 50) + 220,
          x + 130,
          topAt(x + 130) + 250,
          x + 150,
          topAt(x + 150) + thick,
        );
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }
  treeLayer(c, v, i, p, foreground = false) {
    const layer = this.trees[i],
      left = v.camera.x * layer.factor - 150;
    c.fillStyle = mixColor(p.far, p.near, foreground ? 1 : (i + 1) / 6);
    c.strokeStyle = c.fillStyle;
    for (const tr of layer.items) {
      if (tr.x < left - 100 || tr.x > left + v.w + 200) continue;
      const baseOpacity = c.globalAlpha;
      if (foreground)
        c.globalAlpha *= lerp(
          0.08,
          1,
          smooth(
            32,
            115,
            Math.abs(tr.x - v.camera.x * layer.factor - this.playerScreenX),
          ),
        );
      const base = foreground ? 930 : 760 + i * 25,
        top = base - tr.h - 140,
        r = random(tr.seed);
      fillPath(c, () => {
        c.moveTo(tr.x - tr.w * 0.75, base);
        c.quadraticCurveTo(
          tr.x - tr.w * 0.4,
          base - 300,
          tr.x - tr.w * 0.28 + tr.tilt * 300,
          top,
        );
        c.lineTo(tr.x + tr.w * 0.27 + tr.tilt * 300, top);
        c.quadraticCurveTo(
          tr.x + tr.w * 0.32,
          base - 240,
          tr.x + tr.w * 0.7,
          base,
        );
      });
      c.save(); c.clip();
      this.materials.fill(c, "bark", tr.x - tr.w, top, tr.w * 2, base - top, foreground ? 0.65 : i * 0.22);
      c.restore();
      if (i >= 2) {
        c.strokeStyle = mixColor(p.far, [123,151,117], foreground ? 0.14 : 0.28);
        c.lineWidth = 0.8;
        for (let j = 0; j < 5; j++) {
          const yy = 110 + r() * 460, xx = tr.x + (r() - 0.5) * tr.w * 0.45;
          c.beginPath(); c.ellipse(xx, yy, 1.8 + tr.w * 0.06, 8 + r() * 13, tr.tilt * 4, 0, Math.PI * 2); c.stroke();
        }
      }
      c.strokeStyle = mixColor(p.far, p.near, foreground ? 1 : (i + 1) / 6);
      c.lineWidth = 0.8 + i * 0.32;
      const opacity = c.globalAlpha;
      c.globalAlpha *= i < 2 ? 0.25 : i < 4 ? 0.45 : 0.7;
      for (let j = 0; j < (i < 2 ? 3 : i < 4 ? 6 : 8); j++) {
        const y = top + 180 + r() * 630,
          side = r() > 0.5 ? 1 : -1,
          length = 25 + r() * (i < 3 ? 55 : 100);
        c.beginPath();
        c.moveTo(tr.x, y + 15);
        c.quadraticCurveTo(
          tr.x + side * length * 0.4,
          y + 24,
          tr.x + side * length,
          y,
        );
        c.stroke();
        if (i >= 2) {
          const bx = tr.x + side * length;
          c.fillStyle = mixColor(p.far, [58,101,91], foreground ? 0.1 : 0.22);
          for (let leaf = 0; leaf < 7; leaf++) {
            const lx = bx - side * leaf * 6, ly = y - 5 - Math.sin(leaf * 0.6) * 8;
            c.beginPath(); c.ellipse(lx, ly, 5 + i, 2 + i * 0.3, side * 0.45, 0, Math.PI * 2); c.fill();
          }
        }
        if (i > 2 && r() > 0.7) {
          c.beginPath();
          c.moveTo(tr.x + side * length * 0.6, y + 13);
          c.lineTo(tr.x + side * length * 0.7, y - 8);
          c.stroke();
        }
      }
      c.globalAlpha = baseOpacity;
    }
    if (!foreground) {
      fillPath(c, () => {
        c.moveTo(left - 200, 1000);
        for (let x = left - 200; x < left + v.w + 300; x += 60) {
          const y =
            640 +
            i * 23 +
            Math.sin(x * 0.003 + i) * 28 +
            Math.sin(x * 0.008) * 15;
          c.lineTo(x, y);
        }
        c.lineTo(left + v.w + 300, 1000);
        c.closePath();
      });
    }
  }
  guardian(c, v, forest, state, small = false) {
    const x = small
        ? v.w * 0.23 - (v.camera.x - this.guardianAnchor) * 0.035
        : v.w * 0.7 - (v.camera.x - this.guardianAnchor) * 0.05,
      y = (small ? 375 : 285) - v.camera.y * 0.25;
    c.save();
    c.globalAlpha = forest * 0.26;
    c.translate(x, y);
    if (small) c.scale(0.58, 0.58);
    c.fillStyle = "#03103c";
    fillPath(c, () => {
      c.moveTo(-100, 30);
      c.lineTo(-110, -135);
      c.lineTo(-32, -82);
      c.quadraticCurveTo(25, -100, 62, -75);
      c.lineTo(133, -140);
      c.lineTo(122, 22);
      c.bezierCurveTo(171, 170, 126, 260, 125, 420);
      c.lineTo(-73, 420);
      c.bezierCurveTo(-88, 260, -142, 130, -100, 30);
    });
    c.globalAlpha = forest * (state.switches.has("tree") ? 0.9 : 0.65);
    const glow = c.createRadialGradient(8, -5, 2, 8, -5, 100);
    glow.addColorStop(0, "rgba(184,216,255,.25)");
    glow.addColorStop(1, "rgba(160,205,255,0)");
    c.fillStyle = glow;
    c.fillRect(-120, -120, 260, 240);
    if ((v.time + (small ? 4.7 : 0)) % 12 < 11.85) {
      c.fillStyle = "#dbeaff";
      c.shadowColor = "#bbd5ff";
      c.shadowBlur = 22;
      fillPath(c, () => {
        c.moveTo(-66, -20);
        c.quadraticCurveTo(-31, -39, -18, -9);
        c.quadraticCurveTo(-48, 3, -66, -20);
      });
      fillPath(c, () => {
        c.moveTo(41, -10);
        c.quadraticCurveTo(57, -42, 91, -37);
        c.quadraticCurveTo(85, -8, 41, -10);
      });
    }
    c.restore();
    if (!small) this.guardian(c, v, forest * 0.85, state, true);
  }
  platform(c, s, t, p, switches = new Set()) {
    const { x, w, y, type } = s, r = random(s.id * 136 + 37);
    const region = this.activeRegion || regionAt(x + w / 2);
    const ink = mixColor(p.near, p.near, 0);
    c.save();
    if (s.requires && !switches.has(s.requires)) {
      c.fillStyle = ink;
      c.fillRect(x + w - 10, y - 80, 10, 88);
      this.materials.fill(c, "wood", x + w - 10, y - 80, 10, 88);
      c.restore(); return;
    }
    const surface = (material, bottom = 980) => {
      c.save(); c.clip();
      const g = c.createLinearGradient(0, y, 0, bottom);
      g.addColorStop(0, mixColor(p.near, p.far, 0.36));
      g.addColorStop(0.48, mixColor(p.near, p.far, 0.12));
      g.addColorStop(1, ink);
      c.fillStyle = g; c.fillRect(x - 8, y - 8, w + 16, bottom - y + 16);
      this.materials.fill(c, material, x - 8, y - 8, w + 16, bottom - y + 16);
      c.restore();
    };
    c.fillStyle = ink;
    if (type === "roof") {
      fillPath(c, () => {
        c.moveTo(x - 3, y + 1); c.lineTo(x + 6, y - 5);
        c.lineTo(x + w - 6, y - 5); c.lineTo(x + w + 3, y + 1);
        c.lineTo(x + w - 8, y + 30); c.lineTo(x + w - 12, 980);
        c.lineTo(x + 12, 980); c.lineTo(x + 8, y + 30); c.closePath();
      });
      surface("brick");
      c.fillStyle = mixColor(p.near, [69, 92, 111], 0.42);
      c.fillRect(x, y, w, 31);
      this.materials.fill(c, "roof", x, y, w, 31, 1.5);
      c.fillStyle = "rgba(185,202,206,.3)"; c.fillRect(x + 4, y - 2, w - 8, 2);
      c.fillStyle = "rgba(0,5,14,.7)"; c.fillRect(x + 5, y + 30, w - 10, 7);
      c.fillStyle = mixColor(p.near, p.far, 0.5); c.fillRect(x + 6, y + 38, w - 12, 3);
      for (let q = x + 47; q < x + w - 35; q += 87) {
        for (const offset of [77, 183]) {
          const lit = r() > 0.48;
          c.fillStyle = "rgba(2,7,17,.6)"; c.fillRect(q - 4, y + offset - 5, 28, 40);
          c.fillStyle = lit ? "rgba(237,181,101,.66)" : "rgba(108,150,178,.15)";
          c.fillRect(q, y + offset, 19, 28);
          c.fillStyle = ink; c.fillRect(q + 8, y + offset, 2, 28);
          c.fillRect(q, y + offset + 11, 19, 2);
          c.fillStyle = "rgba(160,177,177,.22)";
          c.fillRect(q - 4, y + offset + 29, 27, 3);
          if (lit) {
            c.fillStyle = "rgba(243,182,98,.035)"; c.fillRect(q - 8, y + offset - 10, 35, 50);
          }
        }
      }
      c.strokeStyle = mixColor(p.near, p.far, 0.46); c.lineWidth = 3;
      c.beginPath(); c.moveTo(x + w - 18, y + 34); c.lineTo(x + w - 18, y + 180);
      c.quadraticCurveTo(x + w - 18, y + 192, x + w - 9, y + 194); c.stroke();
      if (w > 350) {
        this.pot(c, x + w - 90, y);
        c.fillStyle = mixColor(p.near, p.far, 0.3); c.fillRect(x + 70, y - 28, 32, 28);
        this.materials.fill(c, "brick", x + 70, y - 28, 32, 28);
        c.fillStyle = ink; c.fillRect(x + 66, y - 31, 40, 5);
        c.fillStyle = "rgba(185,202,206,.3)"; c.fillRect(x + 67, y - 32, 38, 1);
      }
    } else if (type === "earth" || type === "rock") {
      fillPath(c, () => {
        c.moveTo(x - 3, y + 9); c.lineTo(x + 4, y);
        for (let q = x + 10; q < x + w; q += 14) c.lineTo(q, y + r() * 3);
        c.lineTo(x + w, y + 7); c.lineTo(x + w - 10, y + 67);
        c.lineTo(x + w - 28, y + 91); c.lineTo(x + w - 38, 980);
        c.lineTo(x + 22, 980); c.lineTo(x + 12, y + 80); c.closePath();
      });
      surface(type);
      if (type === "earth") {
        c.fillStyle = "rgba(78,116,82,.48)"; c.fillRect(x + 3, y, w - 6, 6);
        c.strokeStyle = "rgba(137,167,119,.6)"; c.lineWidth = 0.9; c.beginPath();
        for (let q = x + 6; q < x + w - 4; q += 4 + r() * 8) {
          const height = 3 + r() * 14;
          c.moveTo(q, y + 2); c.quadraticCurveTo(q - 3, y - height / 2, q + (r() - 0.5) * 11, y - height);
        }
        c.stroke();
        for (let q = x + 28; q < x + w - 20; q += 58) {
          c.strokeStyle = "rgba(134,117,86,.43)"; c.lineWidth = 1.2;
          c.beginPath(); c.moveTo(q, y + 10);
          c.bezierCurveTo(q - 17, y + 61, q + 20, y + 70, q + 11, y + 133);
          c.moveTo(q + 4, y + 73); c.lineTo(q + 27, y + 92); c.stroke();
        }
        if (w > 500) this.stump(c, x + w - 110, y);
        for (let q = x + 34; q < x + w - 35; q += 145) {
          c.strokeStyle = "#87a29c"; c.lineWidth = 1; c.beginPath();
          c.moveTo(q, y); c.lineTo(q, y - 10); c.stroke();
          c.fillStyle = "#6e9998"; c.beginPath(); c.ellipse(q, y - 10, 4.5, 2, 0, Math.PI, 0); c.fill();
        }
      } else {
        c.strokeStyle = "rgba(120,187,190,.48)"; c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(x + 5, y + 1); c.lineTo(x + w - 5, y + 1); c.stroke();
        for (let q = x + 30; q < x + w - 30; q += 95) {
          const cy = y + 40 + r() * 85, height = 15 + r() * 22;
          c.fillStyle = "rgba(76,179,187,.4)";
          fillPath(c, () => { c.moveTo(q - 7, cy); c.lineTo(q - 4, cy - height);
            c.lineTo(q + 1, cy - height - 7); c.lineTo(q + 7, cy - height); c.lineTo(q + 5, cy); c.closePath(); });
          c.strokeStyle = "rgba(153,233,222,.48)"; c.lineWidth = 0.7;
          c.beginPath(); c.moveTo(q + 1, cy - height - 5); c.lineTo(q + 1, cy - 3); c.stroke();
        }
      }
    } else if (type === "wood" || type === "bridge") {
      c.fillStyle = mixColor(p.near, [126,107,79], 0.45); c.fillRect(x, y, w, 17);
      this.materials.fill(c, "wood", x, y, w, 17, 1.5);
      c.fillStyle = "rgba(200,190,154,.4)"; c.fillRect(x, y, w, 2);
      c.fillStyle = ink; c.fillRect(x, y + 17, w, 5);
      for (let q = x + 11; q < x + w; q += 32) {
        c.fillStyle = "rgba(0,4,10,.65)"; c.fillRect(q, y + 1, 1.5, 16);
        c.fillStyle = "rgba(197,193,166,.4)"; c.fillRect(q + 4, y + 5, 1.5, 1.5);
        c.fillRect(q + 4, y + 12, 1.5, 1.5);
      }
      if (!s.optional) {
        for (const q of [x + 25, x + w - 25]) {
          c.fillStyle = mixColor(p.near, p.far, 0.25); c.fillRect(q, y + 20, 13, 410);
          this.materials.fill(c, "wood", q, y + 20, 13, 410);
          c.strokeStyle = ink; c.lineWidth = 5; c.beginPath();
          c.moveTo(q, y + 100); c.lineTo(q + (q < x + w / 2 ? 65 : -65), y + 22); c.stroke();
        }
      } else {
        c.strokeStyle = mixColor(p.near, p.far, 0.5); c.lineWidth = 1.2;
        for (const q of [x + 12, x + w - 12]) {
          c.beginPath(); c.moveTo(q, y - 90); c.lineTo(q, y + 15); c.stroke();
          for (let cy = y - 86; cy < y; cy += 7) { c.beginPath(); c.ellipse(q, cy, 2, 3, 0, 0, Math.PI * 2); c.stroke(); }
        }
      }
      if (type === "bridge") {
        c.strokeStyle = mixColor(p.near, p.far, 0.55); c.lineWidth = 2;
        for (let q = x; q <= x + w; q += 55) {
          c.beginPath(); c.moveTo(q, y - 23); c.lineTo(q, y + 7); c.stroke();
        }
        c.beginPath(); c.moveTo(x, y - 23);
        c.quadraticCurveTo(x + w / 2, y - 12, x + w, y - 23); c.stroke();
      }
    } else {
      fillPath(c, () => {
        c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w - 10, 1000);
        c.lineTo(x + w - 65, 1000); c.lineTo(x + w - 65, y + 115);
        c.bezierCurveTo(x + w - 65, y + 35, x + 65, y + 35, x + 65, y + 115);
        c.lineTo(x + 65, 1000); c.lineTo(x + 10, 1000); c.closePath();
      });
      surface("stone", 1000);
      c.fillStyle = mixColor(p.near, [160,169,153], 0.5); c.fillRect(x, y, w, 8);
      this.materials.fill(c, "stone", x, y, w, 8);
      c.fillStyle = "rgba(215,211,175,.4)"; c.fillRect(x + 2, y, w - 4, 1.5);
      c.strokeStyle = mixColor(p.near, p.far, 0.55); c.lineWidth = 10;
      c.beginPath(); c.moveTo(x + 66, y + 150); c.lineTo(x + 66, y + 115);
      c.bezierCurveTo(x + 66, y + 36, x + w - 66, y + 36, x + w - 66, y + 115);
      c.lineTo(x + w - 66, y + 150); c.stroke();
      c.strokeStyle = "rgba(0,5,13,.4)"; c.lineWidth = 1.3;
      for (let j = 0; j < 11; j++) {
        const u = j / 10, q = x + 65 + u * (w - 130);
        const cy = y + 54 + Math.pow(u * 2 - 1, 2) * 62;
        c.beginPath(); c.moveTo(q, cy - 8); c.lineTo(q + (u - 0.5) * 11, cy + 6); c.stroke();
      }
      if ((this.weights.garden || 0) + (this.weights.forest || 0) > 0.25) {
        c.strokeStyle = "rgba(97,139,92,.5)"; c.lineWidth = 2;
        c.beginPath(); c.moveTo(x + w - 28, y + 5);
        c.bezierCurveTo(x + w - 57, y + 56, x + w - 4, y + 80, x + w - 40, y + 136); c.stroke();
        c.fillStyle = "rgba(107,151,101,.5)";
        for (let j = 0; j < 8; j++) { c.beginPath(); c.ellipse(x + w - 32 + Math.sin(j) * 9, y + 20 + j * 13, 7, 3, j, 0, Math.PI * 2); c.fill(); }
      }
    }
    if (!s.optional && region === "station") {
      c.fillStyle = "#26313b";
      for (let q = x + 7; q < x + w - 4; q += 19) c.fillRect(q, y + 1, 6, 9);
      c.fillStyle = "#9c9b8b"; c.fillRect(x, y, w, 1.5); c.fillRect(x, y + 8, w, 1.2);
      c.strokeStyle = "#23303a"; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x + w - 49, y); c.lineTo(x + w - 49, y - 58); c.stroke();
      c.fillStyle = "#1c2633"; c.fillRect(x + w - 54, y - 63, 10, 17);
      c.fillStyle = "#d8a065"; c.beginPath(); c.arc(x + w - 49, y - 56, 2.2, 0, Math.PI * 2); c.fill();
    }
    if (!s.optional && region === "harbor") {
      c.strokeStyle = "rgba(180,173,143,.55)"; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(x + 25, y + 6); c.quadraticCurveTo(x + 44, y + 49, x + 72, y + 15); c.stroke();
      c.fillStyle = "#35434a"; c.fillRect(x + 23, y - 10, 8, 12); c.fillRect(x + 19, y - 11, 16, 3);
      c.strokeStyle = "rgba(185,197,192,.18)"; c.lineWidth = 1;
      for (let q = x + 14; q < x + w - 12; q += 29) {
        c.beginPath(); c.moveTo(q, y + 24); c.lineTo(q - 2, y + 40 + r() * 48); c.stroke();
      }
    }
    c.restore();
  }
  pot(c, x, y) {
    c.fillStyle = mixColor(this.p.near, this.p.near, 0);
    fillPath(c, () => {
      c.moveTo(x - 9, y - 18);
      c.lineTo(x + 9, y - 18);
      c.lineTo(x + 6, y);
      c.lineTo(x - 6, y);
    });
    c.fillRect(x - 11, y - 20, 22, 4);
    c.strokeStyle = c.fillStyle;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x, y - 19);
    c.quadraticCurveTo(x - 10, y - 42, x + 4, y - 49);
    c.moveTo(x, y - 22);
    c.quadraticCurveTo(x + 15, y - 45, x + 17, y - 39);
    c.moveTo(x, y - 26);
    c.quadraticCurveTo(x - 20, y - 29, x - 17, y - 36);
    c.stroke();
  }
  stump(c, x, y) {
    c.fillStyle = mixColor(this.p.near, this.p.near, 0);
    fillPath(c, () => {
      c.moveTo(x - 24, y + 2);
      c.lineTo(x - 17, y - 29);
      c.lineTo(x + 11, y - 32);
      c.lineTo(x + 18, y - 5);
      c.lineTo(x + 28, y + 1);
    });
    c.strokeStyle = c.fillStyle;
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(x, y - 12);
    c.bezierCurveTo(x + 38, y - 17, x + 21, y - 28, x + 48, y - 29);
    c.stroke();
  }
  lantern(c, x, y, t, active) {
    c.fillStyle = mixColor(this.p.near, this.p.near, 0);
    c.fillRect(x - 2, y - 57, 4, 57);
    c.fillRect(x - 7, y - 59, 14, 3);
    c.fillRect(x - 5, y - 56, 10, 14);
    c.fillRect(x - 7, y - 43, 14, 3);
    if (active) {
      const g = c.createRadialGradient(x, y - 50, 0, x, y - 50, 65);
      g.addColorStop(0, "rgba(246,192,109,.23)");
      g.addColorStop(1, "rgba(241,176,99,0)");
      c.fillStyle = g;
      c.fillRect(x - 65, y - 115, 130, 130);
      c.fillStyle = "#efd4a3";
      c.fillRect(x - 2, y - 54, 4, 10);
    }
  }
  memory(c, m, t) {
    const y = m.y + Math.sin(t * 1.5 + m.id) * 4;
    const g = c.createRadialGradient(m.x, y, 0, m.x, y, 38);
    g.addColorStop(0, "rgba(236,216,154,.25)");
    g.addColorStop(1, "rgba(236,216,154,0)");
    c.fillStyle = g;
    c.fillRect(m.x - 38, y - 38, 76, 76);
    c.fillStyle = "#f0e2b9";
    c.beginPath();
    c.ellipse(m.x, y, 3.3, 5, -0.35 + Math.sin(t) * 0.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#f7edcf60";
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(
        m.x + Math.sin(t * 0.7 + i * 2) * 13,
        y + Math.cos(t + i) * 10,
        1,
        0,
        Math.PI * 2,
      );
      c.fill();
    }
  }
  object(c, o, t, state) {
    const { x, y } = o;
    c.fillStyle = mixColor(this.p.near, this.p.near, 0);
    c.strokeStyle = c.fillStyle;
    if (o.kind === "bell") {
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(x - 15, y);
      c.lineTo(x - 15, y - 90);
      c.quadraticCurveTo(x - 15, y - 108, x + 17, y - 96);
      c.stroke();
      const swing = state.switches.has("bell") ? Math.sin(t * 4) * 0.06 : 0;
      c.save();
      c.translate(x + 12, y - 92);
      c.rotate(swing);
      c.fillStyle = "#a89d84";
      fillPath(c, () => {
        c.moveTo(-5, 3);
        c.quadraticCurveTo(-7, 12, -10, 15);
        c.lineTo(10, 15);
        c.quadraticCurveTo(7, 12, 5, 3);
      });
      c.fillRect(-1, 15, 2, 5);
      c.strokeStyle = "#aa9e7a70";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(0, 19);
      c.lineTo(0, 63);
      c.stroke();
      c.restore();
    }
    if (o.kind === "lantern") {
      this.stump(c, x, y);
      this.lantern(c, x, y - 28, t, state.switches.has("tree"));
    }
    if (o.kind === "home") {
      c.fillStyle = mixColor(this.p.near, this.p.near, 0);
      fillPath(c, () => {
        c.moveTo(x - 65, y);
        c.lineTo(x - 65, y - 110);
        c.lineTo(x - 78, y - 110);
        c.lineTo(x, y - 169);
        c.lineTo(x + 78, y - 110);
        c.lineTo(x + 65, y - 110);
        c.lineTo(x + 65, y);
      });
      c.save(); c.clip();
      this.materials.fill(c, "brick", x - 78, y - 169, 156, 169, 0.85);
      c.restore();
      c.strokeStyle = "rgba(150,162,165,.28)"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x - 74, y - 109); c.lineTo(x, y - 165); c.lineTo(x + 74, y - 109); c.stroke();
      const g = c.createRadialGradient(x, y - 65, 0, x, y - 65, 100);
      g.addColorStop(0, "rgba(244,181,98,.3)");
      g.addColorStop(1, "rgba(244,181,98,0)");
      c.fillStyle = g;
      c.fillRect(x - 100, y - 165, 200, 200);
      c.fillStyle = "#dcb47d";
      c.fillRect(x - 26, y - 99, 52, 68);
      c.fillStyle = "#eace9c";
      c.fillRect(x - 23, y - 96, 46, 62);
      c.fillStyle = "#1b1b2b";
      const opening =
        state.mode === "homecoming" || state.mode === "ending"
          ? smooth(0.3, 1.3, state.cinemaTime)
          : 0;
      const frameAlpha = c.globalAlpha;
      c.globalAlpha *= 1 - opening;
      c.fillRect(x - 2, y - 99, 4, 68);
      c.fillRect(x - 26, y - 65, 52, 3);
      c.globalAlpha = frameAlpha;
      c.fillRect(x - 34, y - 30, 68, 6);
      c.fillStyle = "#947454";
      fillPath(c, () => {
        c.moveTo(x - 22, y - 94);
        c.lineTo(x - 11 - opening * 7, y - 94);
        c.lineTo(x - 18 - opening * 2, y - 43);
        c.lineTo(x - 22, y - 39);
      });
    }
  }
  homeForeground(c, v, state) {
    const home = state.level.interactions.find((o) => o.id === "home"),
      { x, y } = home;
    c.save();
    c.translate(-v.camera.x, -v.camera.y);
    const opening = smooth(0.6, 2.1, state.cinemaTime),
      sway = Math.sin(v.time * 0.7) * 0.6;
    c.fillStyle = "#242030";
    c.fillRect(x - 28, y - 100, 4, 70);
    c.fillRect(x + 23, y - 100, 4, 70);
    c.fillRect(x - 29, y - 100, 58, 4);
    c.fillRect(x - 34, y - 30, 68, 6);
    c.fillStyle = "#99744f";
    fillPath(c, () => {
      c.moveTo(x + 23, y - 96);
      c.lineTo(x + 12 + opening * 9, y - 96);
      c.quadraticCurveTo(
        x + 11 + opening * 11 + sway,
        y - 65,
        x + 15 + opening * 6,
        y - 33,
      );
      c.lineTo(x + 23, y - 32);
    });
    c.fillStyle = "#947454";
    fillPath(c, () => {
      c.moveTo(x - 22, y - 94);
      c.lineTo(x - 11 - opening * 7, y - 94);
      c.lineTo(x - 18 - opening * 2, y - 43);
      c.lineTo(x - 22, y - 39);
    });
    c.strokeStyle = "#7b664b";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(x - 27, y - 98);
    c.lineTo(x - 27 - opening * 15, y - 91);
    c.lineTo(x - 27 - opening * 15, y - 38);
    c.lineTo(x - 27, y - 31);
    c.stroke();
    c.restore();
  }
  foreground(c, v, state) {
    const forest = this.forest,
      p = this.p;
    for (const span of this.spans) {
      const scene = this.scenes[span.key];
      c.save(); c.beginPath(); c.rect(span.left, 0, span.right - span.left, v.h); c.clip();
      if (span.key !== "home") this.environment.foreground(c, v, scene.p, scene.weights);
      if (span.key === "forest") {
        c.globalAlpha = 0.7;
        c.translate(-v.camera.x * 1.14, -v.camera.y * 1.14);
        this.treeLayer(c, v, 5, scene.p, true);
      }
      c.restore();
    }
    // Closest wisps stay below the play plane, never obscuring the landing edge.
    c.fillStyle = mixColor(p.near, [0, 1, 8], 0.5);
    const base = v.h + 45;
    fillPath(c, () => {
      c.moveTo(0, v.h + 10);
      for (let x = -30; x < v.w + 60; x += 24) {
        const wx = x + v.camera.x * 1.2;
        c.lineTo(
          x,
          base - 30 + Math.sin(wx * 0.008) * 21 + Math.sin(wx * 0.03) * 7,
        );
      }
      c.lineTo(v.w, v.h + 80);
      c.lineTo(0, v.h + 80);
    });
    if (!this.reduced) {
      for (const m of this.motes) {
        const x =
            (((m.x -
              v.camera.x * 0.76 +
              Math.sin(v.time * 0.14 + m.phase) * 18) %
              v.w) +
              v.w) %
            v.w,
          y =
            (((m.y - v.camera.y * 0.7 - v.time * m.speed * 0.13) % v.h) + v.h) %
            v.h;
        c.globalAlpha =
          (forest > 0.5 ? 0.14 : 0.06) + Math.sin(v.time + m.phase) * 0.025;
        c.fillStyle = forest > 0.5 ? "#b3caff" : "#c5d5ec";
        c.beginPath();
        c.arc(x, y, m.s * 0.6, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = 1;
    }
    const edge = c.createRadialGradient(
      v.w * 0.5,
      v.h * 0.45,
      v.h * 0.35,
      v.w * 0.5,
      v.h * 0.45,
      v.w * 0.78,
    );
    edge.addColorStop(0, "rgba(0,3,14,0)");
    edge.addColorStop(1, "rgba(0,3,14,.34)");
    c.fillStyle = edge;
    c.fillRect(0, 0, v.w, v.h);
  }
}
