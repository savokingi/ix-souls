import { random } from "./math.js";

const FACTORS = [0.09, 0.18, 0.32, 0.49, 0.68, 0.91];
const CHUNK = 640;
const HEIGHT = 900;
const ZONES = ["canal", "garden", "cave", "observatory", "home"];
const HORIZON = [440, 482, 533, 586, 635, 779];
const TILE_BOUNDS = [
  [[270, 510], [300, 508], [310, 558], [584, 900], [558, 696], [713, 845]],
  [[406, 548], [180, 489], [250, 555], [515, 624], [505, 666], [684, 835]],
  [[0, 478], [0, 363], [380, 603], [584, 900], [550, 675], [716, 810]],
  [[285, 510], [327, 552], [378, 603], [438, 620], [634, 900], [706, 845]],
  [[285, 510], [327, 552], [378, 603], [466, 619], [634, 900], [706, 845]],
];
const PI = Math.PI;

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

function gradient(c, y, bottom, topColor, bottomColor) {
  const g = c.createLinearGradient(0, y, 0, bottom);
  g.addColorStop(0, topColor);
  g.addColorStop(1, bottomColor);
  return g;
}

function water(c, y, r, cold = false) {
  c.fillStyle = gradient(c, y, HEIGHT, cold ? "#244553" : "#334d59", "#111d31");
  c.fillRect(0, y, CHUNK, HEIGHT - y);
  for (let i = 0; i < 114; i++) {
    const dy = r() ** 1.65 * (HEIGHT - y);
    const x = r() * CHUNK;
    const width = 8 + r() * (22 + dy / 6);
    c.fillStyle = i % 5 === 0 ? "#57727c4a" : "#122c3e80";
    c.fillRect(x, y + dy, width, 0.6 + dy / 160);
  }
  line(c, "#7896a65e", 1, 0, y + 1, CHUNK, y + 1);
}

function stone(c, x, y, w, h, r, color = "#293945") {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
  for (let row = 0; row * 11 < h; row++) {
    const yy = y + row * 11;
    line(c, "#09192373", 1, x, yy, x + w, yy);
    for (let xx = x + 17 + (row % 2) * 13; xx < x + w; xx += 29 + r() * 13) {
      line(c, "#09192366", 1, xx, yy, xx - 1, Math.min(yy + 11, y + h));
      c.fillStyle = "#b5b69a18";
      c.fillRect(xx + 1, yy + 1, Math.min(13, x + w - xx), 1);
    }
  }
}

function canalHouse(c, x, y, w, h, r, layer) {
  const wall = ["#4c5868", "#5a515e", "#475e64", "#64626b"][Math.floor(r() * 4)];
  const top = y - h;
  const roof = w * (0.25 + r() * 0.23);
  c.fillStyle = wall;
  c.fillRect(x, top, w, h);
  polygon(c, "#323c4f", x - 4, top + 1, x + w * 0.5, top - roof, x + w + 4, top + 1);
  line(c, "#9a96a17d", 1.5, x - 4, top + 1, x + w * 0.5, top - roof, x + w + 4, top + 1);
  c.fillStyle = "#283746";
  c.fillRect(x + w * 0.72, top - roof * 0.73, 7, roof * 0.75);
  c.fillRect(x + w - 6, top + 1, 6, h);
  for (let yy = top + 13; yy < y - 15; yy += 25) {
    for (let xx = x + 10; xx + 9 < x + w - 4; xx += 16) {
      const lit = r() < (layer === 1 ? 0.17 : 0.28);
      c.fillStyle = "#243544";
      c.fillRect(xx - 1, yy - 1, 10, 15);
      c.fillStyle = lit ? "#d19e67" : "#49626b";
      c.fillRect(xx + 1, yy, 6, 11);
      line(c, lit ? "#755e51" : "#314657", 1, xx + 4, yy, xx + 4, yy + 11);
      line(c, "#9c92904d", 1, xx - 2, yy + 14, xx + 10, yy + 14);
    }
    line(c, "#beb3af2d", 1, x + 1, yy + 18, x + w - 6, yy + 18);
  }
  disk(c, "#84949682", x + w * 0.5, top - roof * 0.37, 3);
}

function canal(c, index, r, tile) {
  const y = HORIZON[index];
  if (index === 0) return ridge(c, index, r, tile, "#404f63", "#606779");
  if (index === 1 || index === 2) {
    for (let x = 5; x < CHUNK - 43;) {
      const w = Math.min(39 + r() * 46, CHUNK - x - 4);
      canalHouse(c, x, y - 9, w, 52 + r() * (index === 1 ? 61 : 100), r, index);
      x += w + 6 + r() * 12;
    }
    stone(c, 0, y - 11, CHUNK, 21, r);
    line(c, "#819798", 2, 0, y - 11, CHUNK, y - 11);
  }
  if (index === 3) {
    water(c, y, r);
    for (let i = 0; i < 19; i++) {
      const x = r() * CHUNK;
      const tint = i % 4 === 0 ? "#b4926482" : "#8199a744";
      const depth = 14 + r() * 100;
      for (let yy = y + 2; yy < y + depth; yy += 3 + r() * 3) {
        const offset = (r() - 0.5) * (8 + (yy - y) * 0.33);
        line(c, tint, 1, x + offset, yy, x + offset + 2 + r() * 15, yy);
      }
    }
  }
  if (index === 4) {
    if (tile % 3 === 0) {
      const x = 92;
      c.beginPath();
      c.moveTo(x, y + 18);
      c.quadraticCurveTo(x + 131, y - 78, x + 263, y + 18);
      c.lineTo(x + 263, y + 51);
      c.quadraticCurveTo(x + 131, y - 42, x, y + 51);
      c.closePath();
      c.fillStyle = "#263944";
      c.fill();
      for (let i = 0; i < 27; i++) {
        const t = i / 26;
        const xx = x + t * 263;
        const yy = y + 18 - 192 * t * (1 - t);
        line(c, "#6c8284", 1, xx, yy + 3, xx, yy - 19);
        if (i % 3 === 0) line(c, "#8c9290", 1, xx, yy + 9, xx, yy + 25);
      }
      c.strokeStyle = "#859791";
      c.lineWidth = 2;
      for (const offset of [-19, 2]) {
        c.beginPath();
        c.moveTo(x, y + 18 + offset);
        c.quadraticCurveTo(x + 131, y - 78 + offset, x + 263, y + 18 + offset);
        c.stroke();
      }
    } else {
      const x = 130 + r() * 300;
      disk(c, "#12263483", x + 39, y + 13, 61, 3);
      polygon(c, "#172938", x - 6, y, x + 80, y - 3, x + 67, y + 11, x + 14, y + 11);
      line(c, "#aea48b", 1.4, x - 6, y, x + 44, y + 2, x + 80, y - 3);
      line(c, "#839b9f", 1, x + 28, y, x + 55, y + 17);
    }
  }
  if (index === 5) for (let i = 0; i < 36; i++) reed(c, r() * CHUNK, y + r() * 60, 16 + r() * 42, r);
}

function reed(c, x, y, h, r) {
  const bend = (r() - 0.5) * 22;
  c.beginPath();
  c.moveTo(x, y);
  c.quadraticCurveTo(x - bend / 3, y - h * 0.58, x + bend, y - h);
  c.strokeStyle = "#34494b";
  c.lineWidth = 1.7;
  c.stroke();
  if (r() > 0.6) disk(c, "#645f57", x + bend, y - h, 2.4, 6);
}

function leaf(c, x, y, length, tilt, color, vein) {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.beginPath();
  c.moveTo(0, 0);
  c.bezierCurveTo(-length * 0.27, -length * 0.32, -length * 0.22, -length * 0.76, 0, -length);
  c.bezierCurveTo(length * 0.23, -length * 0.8, length * 0.24, -length * 0.3, 0, 0);
  c.fillStyle = color;
  c.fill();
  line(c, vein, 0.8, 0, -length * 0.05, 0, -length * 0.87);
  for (let i = 2; i < 6; i++) {
    const yy = -length * i / 8;
    line(c, vein, 0.7, -length * 0.13, yy - length * 0.1, 0, yy, length * 0.13, yy - length * 0.08);
  }
  c.restore();
}

function greenhouse(c, index, r) {
  const y = HORIZON[index];
  if (index === 0) {
    for (let i = 0; i < 13; i++) disk(c, "#385453", i * 52, y + 62, 42, 28 + r() * 45);
  }
  if (index === 1 || index === 2) {
    const x = index === 1 ? 57 : 20;
    const w = index === 1 ? 516 : 600;
    const top = index === 1 ? 185 : 259;
    const shoulder = top + 138;
    const arch = () => {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x, shoulder);
      c.bezierCurveTo(x, top - 32, x + w, top - 32, x + w, shoulder);
      c.lineTo(x + w, y);
      c.closePath();
    };
    arch();
    c.fillStyle = gradient(c, top, y, "#8ab19a20", "#2f514c69");
    c.fill();
    c.save();
    c.clip();
    for (let i = 0; i < 17; i++) {
      const xx = x + i * w / 16;
      const xxTop = x + w * 0.5 + (xx - x - w * 0.5) * 0.68;
      if (i % 3 === 1) polygon(c, "#c7d7a910", xx, y, xxTop, top, xxTop + 23, top, xx + 25, y);
      line(c, "#79a18e86", i % 4 === 0 ? 2 : 1, xxTop, top, xx, shoulder + 35, xx, y);
      line(c, "#143b35ba", 2.2, xxTop + 2, top, xx + 2, shoulder + 35, xx + 2, y);
    }
    for (let yy = top + 34; yy < y; yy += 30) {
      c.beginPath();
      c.moveTo(x, yy);
      c.quadraticCurveTo(x + w / 2, yy - 17 * (1 - (yy - top) / (y - top)), x + w, yy);
      c.strokeStyle = "#a3b7a962";
      c.lineWidth = 1;
      c.stroke();
      for (let i = 0; i < 17; i++) {
        const q = i / 16;
        const xx = x + w * (0.5 + (q - 0.5) * (yy > shoulder + 35 ? 1 : 0.69 + 0.31 * (yy - top) / (shoulder + 35 - top)));
        const jointY = yy - 34 * q * (1 - q) * (1 - (yy - top) / (y - top));
        disk(c, "#bec7a882", xx, jointY, 1.7);
        if (r() < 0.33) line(c, "#c8d0b32c", 1, xx + 6, jointY + 9, xx + 16, jointY + 4);
      }
    }
    c.restore();
    arch();
    c.strokeStyle = "#466d60";
    c.lineWidth = 4;
    c.stroke();
    line(c, "#b0bba269", 2, x - 1, y - 2, x + w + 1, y - 2);
    if (index === 2) {
      c.fillStyle = "#25413d";
      c.fillRect(x + 1, y, w - 2, 19);
      for (let i = 0; i < 25; i++) {
        const xx = x + 9 + r() * (w - 18);
        const yy = y - r() * 67;
        leaf(c, xx, yy, 16 + r() * 26, r() * 2 - 1, "#456b55", "#86a97a70");
      }
    }
  }
  if (index === 3 || index === 5) {
    for (let i = 0; i < 8; i++) {
      const x = 31 + 81 * i + (r() - 0.5) * 29;
      const plantY = y + 12 + r() * (index === 5 ? 43 : 24);
      const h = (24 + r() * 53) * (index === 5 ? 1 : 0.73);
      const stem = "#527060";
      for (let j = 0; j < 5; j++) {
        const tilt = (j - 2) * 0.47;
        const yy = plantY - r() * 19;
        line(c, stem, 1.3, x, plantY, x + tilt * 8, yy);
        leaf(c, x + tilt * 8, yy, h * (0.43 + r() * 0.57), tilt, index === 5 ? "#274e44" : "#385d4e", "#87a58268");
      }
      if (i % 3 === 1) {
        const tip = plantY - h - 4;
        line(c, stem, 1.2, x, plantY, x - 4, tip);
        for (let j = 0; j < 5; j++) disk(c, j % 2 ? "#ac968e" : "#877b9c", x - 5 + r() * 7, tip - r() * 13, 2.6, 3.2);
      }
    }
  }
  if (index === 4) {
    for (let x = 25; x < CHUNK - 30; x += 87 + r() * 50) {
      const length = 28 + r() * 49;
      const top = y - r() * 15 - 8;
      const lean = (r() - 0.5) * 28;
      c.beginPath();
      c.moveTo(x, y + 25);
      c.quadraticCurveTo(x + lean * 1.4, y - length / 3, x + lean, top - length);
      c.strokeStyle = "#547663";
      c.lineWidth = 2;
      c.stroke();
      for (let i = 1; i < 6; i++) {
        const yy = top - length * i / 6;
        const tilt = i % 2 === 0 ? 1 : -1;
        leaf(c, x + lean * 1.36, yy, 12 + r() * 15, tilt * 1.02, "#365a4d", "#8dac7854");
      }
      disk(c, "#927d7e", x + lean, top - length, 2.8, 4.2);
    }
  }
}

function ridge(c, index, r, tile, face, lighter) {
  const h = HORIZON[index];
  const edge = (n) => Math.sin(n * 2.73 + index) * 23;
  const points = [0, h - 58 + edge(tile)];
  for (let i = 1; i < 9; i++) points.push(i * CHUNK / 9, h - 30 - r() * (i % 2 ? 110 : 73));
  points.push(CHUNK, h - 58 + edge(tile + 1));
  const skyline = [points[0], points[1]];
  for (let i = 0; i < points.length - 2; i += 2) {
    const [x, y, nextX, nextY] = points.slice(i, i + 4);
    for (let j = 1; j < 5; j++) {
      const t = j / 5;
      skyline.push(x + (nextX - x) * t, y + (nextY - y) * t + (r() - 0.5) * 13);
    }
    skyline.push(nextX, nextY);
  }
  c.save();
  polygon(c, gradient(c, h - 145, h + 62, lighter, face), ...skyline, CHUNK, h + 68, 0, h + 68);
  c.clip();
  for (let i = 0; i < points.length - 2; i += 2) {
    const [x, y, nextX, nextY] = points.slice(i, i + 4);
    const highX = y < nextY ? x : nextX;
    const highY = Math.min(y, nextY);
    const jointX = highX + 10 + r() * 18;
    const jointY = highY + 28 + r() * 38;
    polygon(c, "#171e3638", highX, highY, jointX, jointY, jointX + 20, jointY + 26, nextX + 45, h + 68, nextX + 2, h + 68);
    polygon(c, "#a9b5b137", highX, highY, jointX, jointY, jointX - 19, jointY + 11, x - 12, h + 35);
    line(c, "#bbbec133", 1, highX, highY, jointX, jointY, jointX - 14, jointY + 23, nextX - 6, h + 51);
    for (let j = 0; j < 7; j++) {
      const xx = x + r() * (nextX - x);
      const yy = highY + 14 + r() * (h + 41 - highY);
      const length = 11 + r() * 42;
      line(c, j % 3 === 0 ? "#bac4c43c" : "#1d273e44", 1, xx, yy, xx + length * 0.62, yy + length * 0.25, xx + length, yy + length * 0.49);
    }
  }
  for (let i = 0; i < 163; i++) {
    const x = r() * CHUNK;
    const y = h - 125 + r() * 179;
    const size = 0.35 + r() * 1.25;
    disk(c, i % 4 === 0 ? "#c6c6bd40" : "#1c29443b", x, y, size * 1.43, size);
  }
  const haze = gradient(c, h + 16, h + 68, "#22305000", "#202d4449");
  c.fillStyle = haze;
  c.fillRect(0, h + 16, CHUNK, 52);
  c.restore();
}

function crystal(c, x, y, h, tilt, r) {
  const w = h * 0.22;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  polygon(c, "#214753", -w, 0, -w * 0.75, -h * 0.8, 0, -h, w, -h * 0.73, w * 0.93, 0);
  polygon(c, "#437a82", -w * 0.75, -h * 0.8, 0, -h, w * 0.08, -h * 0.7, -w * 0.08, -2, -w, 0);
  polygon(c, "#6ba4a3", -w * 0.75, -h * 0.8, 0, -h, w, -h * 0.73, w * 0.08, -h * 0.7);
  line(c, "#8ed1c488", 0.8, -w, -2, -w * 0.75, -h * 0.8, 0, -h);
  line(c, "#73b5ac9e", 0.8, -w * 0.25, -h * 0.31, w * 0.6, -h * (0.32 + r() * 0.12));
  c.restore();
}

function cave(c, index, r, tile) {
  const y = HORIZON[index];
  if (index === 0 || index === 1) {
    const bottom = index === 0 ? 340 : 223;
    const edge = (n) => Math.sin(n * 1.93 + index) * 29;
    const points = [0, bottom + edge(tile)];
    for (let i = 1; i < 16; i++) {
      const x = i * CHUNK / 16;
      const yy = bottom - r() * (index === 0 ? 105 : 70);
      points.push(x - 13, yy, x, yy + (i % 3 === 0 ? 42 + r() * 64 : 9 + r() * 23));
    }
    points.push(CHUNK, bottom + edge(tile + 1));
    c.save();
    polygon(c, gradient(c, 0, bottom + 120, index === 1 ? "#19192e" : "#22243b", "#384359"), ...points, CHUNK, -20, 0, -20);
    c.clip();
    for (let i = 2; i < points.length - 4; i += 4) {
      const x = points[i + 2], tip = points[i + 3];
      polygon(c, index === 1 ? "#55607460" : "#75859450", x - 13, points[i + 1], x - 6, tip - 21, x, tip, x - 3, tip - 38, x + 7, points[i + 1] - 33);
      const shoulder = points[i + 1] - 46 - r() * 37;
      const bend = x - 15 - r() * 24;
      polygon(c, "#1a203881", x - 62, shoulder - 24, bend, shoulder, x + 3, tip - 24, x + 12, shoulder + 1, x + 21, shoulder - 34);
      line(c, "#9ca5b13a", 1.2, x - 54, shoulder - 18, bend, shoulder, x - 4, tip - 31);
      for (let j = 0; j < 5; j++) {
        const yy = shoulder - 32 + j * 12;
        const xx = x - 18 + r() * 25;
        line(c, "#879d9c46", 0.8, xx - 13, yy, xx, yy + 2 + r() * 8, xx + 4, yy + 17);
        if (j % 2 === 0) disk(c, "#a4af9d55", xx, yy + 3, 1 + r() * 1.1, 0.85);
      }
    }
    for (let j = 0; j < 5; j++) {
      const yy = 33 + j * 24;
      const rockLine = [];
      for (let i = 0; i <= 8; i++) {
        const worldX = tile * 8 + i;
        rockLine.push(CHUNK / 8 * i, yy + 13 * Math.sin(worldX * 0.83 + j) + 10 * Math.cos(worldX * 0.31 - j));
      }
      line(c, j % 2 ? "#8390a633" : "#171a30bc", j % 2 ? 2 : 5, ...rockLine);
    }
    c.restore();
  }
  if (index === 2) {
    ridge(c, index, r, tile, "#313449", "#4b5a68");
    for (let i = 0; i < 24; i++) {
      const x = 14 + r() * (CHUNK - 28), yy = y - r() * 28;
      line(c, "#7ca0a15e", 1, x, yy, x + r() * 35, yy - 3 - r() * 10);
    }
  }
  if (index === 3) water(c, y, r, true);
  if (index === 4 || index === 5) {
    for (let i = 0; i < 5; i++) {
      const x = 52 + i * 123 + r() * 34;
      const bottom = y + r() * 25;
      const h = 20 + r() * (index === 4 ? 53 : 33);
      disk(c, "#1a2934c5", x, bottom + 2, h * 0.71, 6);
      if (index === 4) {
        disk(c, "#3e808129", x, bottom - h * 0.22, h * 0.67, h * 0.48);
        line(c, "#56949960", 1.6, x - h * 0.65, bottom + 10, x + h * 0.68, bottom + 10);
      }
      for (let j = -1; j <= 1; j++) crystal(c, x + j * h * 0.29, bottom, h * (j ? 0.47 + r() * 0.19 : 1), j * 0.33 + r() * 0.11, r);
    }
  }
}

function dome(c, x, y, w, r) {
  const top = y - w * 0.47;
  stone(c, x, y - 18, w, w * 0.26, r, "#48515b");
  c.beginPath();
  c.moveTo(x, y - 18);
  c.bezierCurveTo(x + 2, top - 48, x + w - 2, top - 48, x + w, y - 18);
  c.closePath();
  c.fillStyle = gradient(c, top - 31, y - 18, "#7b9594", "#304854");
  c.fill();
  for (let i = -3; i <= 3; i++) {
    c.beginPath();
    c.moveTo(x + w * 0.5 + i * w * 0.03, top - 9 - (3 - Math.abs(i)) * 6);
    c.quadraticCurveTo(x + w * 0.5 + i * w * 0.11, top + 8, x + w * 0.5 + i * w * 0.13, y - 18);
    c.strokeStyle = i === 1 ? "#a4acab" : "#263e4d91";
    c.lineWidth = i === 1 ? 3 : 1.3;
    c.stroke();
  }
  line(c, "#a9aba385", 2, x - 5, y - 18, x + w + 5, y - 18);
  for (let xx = x + 13; xx < x + w - 8; xx += 20) {
    c.fillStyle = "#272a3b";
    c.fillRect(xx, y - 12, 8, 15);
    c.fillStyle = r() > 0.54 ? "#b8946e" : "#637480";
    c.fillRect(xx + 2, y - 10, 4, 10);
  }
  line(c, "#bac8b8", 1.4, x + w / 2, top - 27, x + w / 2, top - 43);
  disk(c, "#b2b5a1", x + w / 2, top - 43, 2.8);
}

function armillary(c, x, y, r) {
  stone(c, x - 8, y - 24, 16, 24, r, "#3a4855");
  line(c, "#8f9690", 2.5, x - 28, y - 30, x + 26, y - 92);
  for (const angle of [-0.81, -0.07, 0.68]) {
    c.beginPath();
    c.ellipse(x, y - 61, 43, angle ? 17 : 38, angle, 0, 2 * PI);
    c.strokeStyle = angle < 0 ? "#bac1a2" : "#767e78";
    c.lineWidth = 2;
    c.stroke();
  }
  disk(c, "#a9a185", x, y - 61, 4);
}

function mountain(c, index, r, tile, home = false) {
  const y = HORIZON[index];
  if (index < 3) {
    const faces = home ? ["#3d4d69", "#36455e", "#293b53"] : ["#4c4a66", "#3f435c", "#30364e"];
    const lights = home ? ["#687989", "#535d78", "#414e63"] : ["#757489", "#5a646e", "#505568"];
    ridge(c, index, r, tile, faces[index], lights[index]);
  }
  if (index === 3 && !home) {
    const x = 49 + r() * 34;
    const width = 137 + r() * 31;
    const annex = x + width - 18;
    stone(c, x - 17, y - 6, width + 140, 19, r, "#414656");
    stone(c, annex, y - 32, 113, 41, r, "#48535d");
    line(c, "#818d8b8c", 1.6, annex, y - 32, annex + 116, y - 32);
    dome(c, x, y - 20, width, r);
    dome(c, annex + 72, y - 29, 66 + r() * 17, r);
    for (let i = 0; i < 3; i++) {
      const yy = y - 3 + i * 4;
      line(c, "#8d898676", 1, annex - 7 - i * 6, yy, annex + 33 + i * 6, yy);
    }
    const instrument = 449 + r() * 43;
    armillary(c, instrument, y + 3, r);
    for (let xx = instrument - 79; xx < instrument + 86; xx += 18) {
      line(c, "#77828a", 1, xx, y + 7, xx, y - 3);
    }
    line(c, "#939b9a", 1.2, instrument - 82, y - 3, instrument + 84, y - 3);
    stone(c, 0, y + 7, CHUNK, 24, r, "#35384d");
    line(c, "#81818e88", 2.5, 0, y + 7, CHUNK, y + 7);
  }
  if (index === 3 && home) {
    for (let i = 0; i < 8; i++) {
      const x = 8 + 79 * i + r() * 27;
      const h = 53 + r() * 45;
      for (let j = 0; j < 4; j++) {
        const yy = y - h + 18 * j;
        polygon(c, "#293f4d", x, yy - 8, x + 14 + j * 5, yy + 33, x - 13 - j * 5, yy + 33);
        line(c, "#64827e54", 1, x, yy - 6, x - 12 - j * 5, yy + 29);
      }
    }
  }
  if (index === 4) {
    const rgb = home ? "34,50,65" : "34,36,55";
    c.fillStyle = gradient(c, y, HEIGHT, `rgba(${rgb},0.48)`, `rgba(${rgb},0.72)`);
    c.fillRect(0, y, CHUNK, HEIGHT - y);
    line(c, `rgba(${rgb},0.45)`, 3, 0, y + 15, CHUNK, y + 15);
  }
  if (index === 5) for (let i = 0; i < 21; i++) reed(c, r() * CHUNK, y + r() * 63, 16 + r() * 47, r);
}

function drawZone(c, zone, index, tile) {
  const r = random((tile + 100) * 3571 + index * 1901 + zone * 9841);
  switch (zone) {
    case 0: return canal(c, index, r, tile);
    case 1: return greenhouse(c, index, r);
    case 2: return cave(c, index, r, tile);
    case 3: return mountain(c, index, r, tile);
    case 4: return mountain(c, index, r, tile, true);
  }
}

export class EnvironmentRenderer {
  constructor() {
    this.reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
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

  sky(c, { w, h, camera, time }, p, weights) {
    c.save();
    const muted = (color) => `rgb(${color.map((v, i) => Math.round(v * 0.63 + [33, 39, 57][i] * 0.37))})`;
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, muted(p.top));
    sky.addColorStop(0.64, muted(p.mid));
    sky.addColorStop(1, muted(p.bottom));
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const caveShade = 1 - weights.cave * 0.9;
    const moonX = w * 0.74, moonY = 171 - camera.y * 0.04;
    const ambient = c.createRadialGradient(moonX, moonY + 57, 14, moonX, moonY + 57, Math.max(w * 0.61, 425));
    ambient.addColorStop(0, `rgba(171,180,180,${0.27 * caveShade})`);
    ambient.addColorStop(0.56, `rgba(136,150,180,${0.12 * caveShade})`);
    ambient.addColorStop(1, "rgba(134,154,187,0)");
    c.fillStyle = ambient;
    c.fillRect(0, 0, w, h);
    c.globalAlpha *= caveShade;
    for (const star of this.stars) {
      const drift = camera.x * 0.047;
      let x = ((star.x - drift) % 2200 + 2200) % 2200;
      const opacity = star.opacity * (this.reduced ? 1 : 0.88 + 0.12 * Math.sin(time * 0.8 + star.phase));
      for (; x < w; x += 2200) disk(c, `rgba(218,218,206,${opacity})`, x, star.y - camera.y * 0.035, star.radius);
    }
    const moonFade = 0.63 + weights.observatory * 0.20;
    c.globalAlpha *= moonFade;
    const radius = 23 + weights.observatory * 9;
    const halo = c.createRadialGradient(moonX, moonY, radius * 0.6, moonX, moonY, radius * 3);
    halo.addColorStop(0, "#e5d6b87d");
    halo.addColorStop(0.44, "#c7c2d02d");
    halo.addColorStop(1, "#b2add200");
    disk(c, halo, moonX, moonY, radius * 3);
    disk(c, gradient(c, moonY - radius, moonY + radius, "#ddd3b7", "#a9adb8"), moonX, moonY, radius);
    const r = random(926);
    for (let i = 0; i < 12; i++) {
      const arc = r() * PI * 2, length = r() * radius * 0.67;
      const size = 1.4 + r() * radius * 0.19;
      disk(c, i % 2 ? "#8c95a323" : "#e5d8ab46", moonX + Math.cos(arc) * length, moonY + Math.sin(arc) * length, size, size * 0.7);
    }

    const cloudShift = camera.x * 0.065 + (this.reduced ? 0 : time * 2.1);
    c.globalAlpha = caveShade * 0.56;
    for (let i = 0; i < 8; i++) {
      const y = 116 + 36 * i + r() * 27;
      const base = i * 293 + r() * 86;
      const width = 120 + r() * 263;
      const x = ((base - cloudShift) % 2340 + 2340) % 2340;
      for (let xx = x - 2340; xx < w + width; xx += 2340) {
        if (xx + width < 0) continue;
        const tint = c.createRadialGradient(xx, y, 0, xx, y, width);
        tint.addColorStop(0, "#b8b8bd44");
        tint.addColorStop(0.58, "#9999b333");
        tint.addColorStop(1, "#aaa5bc00");
        c.beginPath();
        c.moveTo(xx - width, y + 2);
        c.bezierCurveTo(xx - width * 0.33, y - 16, xx + width * 0.16, y + 2, xx + width, y - 9);
        c.bezierCurveTo(xx + width * 0.46, y + 8, xx - width * 0.37, y + 9, xx - width, y + 2);
        c.fillStyle = tint;
        c.fill();
      }
    }
    if (weights.observatory > 0) {
      c.globalAlpha = weights.observatory * 0.57;
      const width = Math.min(256, w * 0.5);
      const x = w * 0.17, y = 134 - camera.y * 0.05;
      const points = [x, y + 22, x + width * 0.24, y, x + width * 0.49, y + 18, x + width * 0.67, y - 14, x + width, y - 12];
      line(c, "#bdc5cc72", 0.9, ...points);
      for (let i = 0; i < points.length; i += 2) {
        disk(c, "#e5dbc9", points[i], points[i + 1], i === 0 ? 2.2 : 1.6);
      }
    }
    c.restore();
  }

  layer(c, view, index, _p, weights) {
    this.drawChunks(c, view, index, weights);
  }

  foreground(c, view, _p, weights) {
    this.drawChunks(c, view, 5, weights);
  }

  drawChunks(c, { camera, h, w }, index, weights) {
    const factor = FACTORS[index];
    const left = camera.x * factor;
    const first = Math.floor(left / CHUNK);
    const end = Math.floor((left + w) / CHUNK);
    const baseY = index === 5 ? h - 760 - Math.min(camera.y * 0.18, 12) : -camera.y * factor;
    const initialAlpha = c.globalAlpha;
    c.save();
    for (let zone = 0; zone < ZONES.length; zone++) {
      const alpha = weights[ZONES[zone]];
      if (alpha < 0.006 || !(alpha > 0)) continue;
      const [top, bottom] = TILE_BOUNDS[zone][index];
      const y = zone === 2 && index < 2 ? Math.min(baseY, 0) : baseY;
      c.globalAlpha = initialAlpha * alpha;
      for (let tile = first; tile <= end; tile++) {
        const key = `${zone}|${index}|${tile}`;
        let buffer = this.cache.get(key);
        if (!buffer) {
          buffer = document.createElement("canvas");
          buffer.width = CHUNK;
          buffer.height = bottom - top;
          const painting = buffer.getContext("2d");
          painting.translate(0, -top);
          drawZone(painting, zone, index, tile);
          if (this.cache.size === 46) this.cache.delete(this.cache.keys().next().value);
          this.cache.set(key, buffer);
        }
        c.drawImage(buffer, tile * CHUNK - left, y + top);
      }
    }
    c.restore();
  }
}
