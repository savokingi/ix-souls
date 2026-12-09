import { random } from "./math.js";

// Small transparent, seamless material tiles. Generated once, shared by every
// platform and background facade; no texture generation in the render loop.
export class MaterialTextures {
  constructor() {
    this.tiles = new Map();
    this.patterns = new WeakMap();
    for (const kind of ["brick", "stone", "roof", "earth", "wood", "rock", "bark"]) {
      const tile = document.createElement("canvas");
      tile.width = tile.height = 256;
      const c = tile.getContext("2d"), r = random(173 + kind.length * 971 + kind.charCodeAt(0));
      if (kind === "brick" || kind === "stone") {
        const height = kind === "brick" ? 16 : 32;
        const width = kind === "brick" ? 48 : 64;
        for (let row = 0; row < 256 / height; row++) {
          for (let x = -(row % 2) * width / 2; x < 256; x += width) {
            const y = row * height;
            c.fillStyle = `rgba(157,181,187,${0.04 + r() * 0.1})`;
            c.fillRect(x + 1, y + 1, width - 2, height - 2);
            c.fillStyle = "rgba(2,7,13,.4)";
            c.fillRect(x, y, width, 1.5);
            c.fillRect(x, y, 1.5, height);
            c.fillStyle = "rgba(197,202,182,.12)";
            c.fillRect(x + 2, y + 2, width - 5, 0.7);
            if (r() > 0.6) {
              c.strokeStyle = "rgba(0,4,10,.35)";
              c.lineWidth = 0.7;
              c.beginPath(); c.moveTo(x + width * 0.6, y + 2);
              c.lineTo(x + width * 0.49, y + height * 0.55);
              c.lineTo(x + width * 0.56, y + height - 2); c.stroke();
            }
          }
        }
      } else if (kind === "roof") {
        for (let row = -1; row < 16; row++) {
          for (let x = -(row % 2) * 16; x < 256; x += 32) {
            const y = row * 16;
            c.fillStyle = `rgba(118,153,178,${0.11 + r() * 0.18})`;
            c.fillRect(x + 1, y + 1, 30, 14);
            c.strokeStyle = "rgba(198,213,218,.22)";
            c.lineWidth = 0.8;
            c.beginPath(); c.moveTo(x + 1, y + 2); c.lineTo(x + 3, y + 14);
            c.lineTo(x + 30, y + 14); c.stroke();
            c.fillStyle = "rgba(0,5,16,.5)"; c.fillRect(x, y + 15, 32, 1);
          }
        }
      } else if (kind === "wood" || kind === "bark") {
        for (let x = 0; x < 256; x += kind === "wood" ? 32 : 16) {
          c.fillStyle = `rgba(161,136,104,${0.06 + r() * 0.16})`;
          c.fillRect(x, 0, 29, 256);
          c.fillStyle = "rgba(0,5,12,.5)"; c.fillRect(x, 0, 1.5, 256);
          for (let j = 0; j < 5; j++) {
            const q = x + 3 + r() * 24, y = r() * 256;
            c.strokeStyle = j % 2 ? "rgba(204,182,148,.15)" : "rgba(0,5,12,.4)";
            c.lineWidth = 0.7; c.beginPath(); c.moveTo(q, y - 45);
            c.bezierCurveTo(q - 7, y, q + 8, y + 10, q, y + 70); c.stroke();
          }
          c.strokeStyle = "rgba(8,10,14,.5)"; c.beginPath();
          c.ellipse(x + 15, 40 + r() * 170, 4, 12, 0, 0, Math.PI * 2); c.stroke();
        }
      } else {
        for (let y = 0; y < 256; y += kind === "earth" ? 24 : 47) {
          c.strokeStyle = "rgba(160,184,177,.17)";
          c.lineWidth = 1.3; c.beginPath(); c.moveTo(0, y);
          for (let x = 0; x <= 256; x += 16) c.lineTo(x, y + Math.sin(x * 0.049 + y) * 7);
          c.stroke();
        }
        for (let i = 0; i < 75; i++) {
          const x = r() * 256, y = r() * 256;
          c.fillStyle = `rgba(174,184,167,${0.06 + r() * 0.17})`;
          c.beginPath(); c.ellipse(x, y, 1 + r() * 8, 1 + r() * 3, r(), 0, Math.PI * 2); c.fill();
          if (kind === "rock") {
            c.strokeStyle = "rgba(0,7,17,.4)"; c.lineWidth = 1;
            c.beginPath(); c.moveTo(x, y); c.lineTo(x + 14, y + 21);
            c.lineTo(x + 9, y + 39); c.stroke();
          }
        }
      }
      for (let i = 0; i < 950; i++) {
        c.fillStyle = r() > 0.5 ? "rgba(215,217,201,.09)" : "rgba(0,0,9,.14)";
        c.fillRect(r() * 256, r() * 256, 0.5 + r(), 0.5 + r());
      }
      this.tiles.set(kind, tile);
    }
  }
  fill(c, kind, x, y, w, h, opacity = 1) {
    let patterns = this.patterns.get(c);
    if (!patterns) { patterns = new Map(); this.patterns.set(c, patterns); }
    if (!patterns.has(kind)) patterns.set(kind, c.createPattern(this.tiles.get(kind), "repeat"));
    c.save(); c.globalAlpha *= opacity; c.fillStyle = patterns.get(kind);
    c.fillRect(x, y, w, h); c.restore();
  }
}
