import { random } from "./math.js";

const FACTORS = [0.09, 0.18, 0.32, 0.49, 0.68, 0.91];
const CHUNK = 640;
const HEIGHT = 900;
const ZONES = ["canal", "garden", "cave", "observatory", "home", "harbor", "station"];
const HORIZON = [440, 482, 533, 586, 635, 779];
const TILE_BOUNDS = [
  [[270, 510], [300, 508], [310, 558], [584, 900], [558, 696], [713, 845]],
  [[406, 548], [180, 489], [250, 555], [515, 624], [505, 666], [684, 835]],
  [[0, 478], [0, 363], [380, 603], [584, 900], [550, 675], [716, 810]],
  [[285, 510], [327, 552], [378, 603], [438, 620], [634, 900], [706, 845]],
  [[285, 510], [327, 552], [378, 603], [466, 619], [634, 900], [706, 845]],
  [[347, 455], [349, 496], [375, 900], [226, 654], [477, 660], [762, 817]],
  [[288, 509], [329, 551], [375, 561], [367, 633], [511, 834], [784, 822]],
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

function seaTexture(c, y, r) {
  c.fillStyle = gradient(c, y, HEIGHT, "#465e6a", "#142530");
  c.fillRect(0, y, CHUNK, HEIGHT - y);
  for (let i = 0; i < 430; i++) {
    const depth = r() ** 2 * (HEIGHT - y);
    const x = r() * CHUNK;
    const length = 4 + r() * (16 + depth * 0.21);
    const color = i % 7 === 0 ? "#a5b8b057" : i % 3 === 0 ? "#76919c39" : "#1d384b60";
    line(c, color, 0.65 + depth * 0.004, x, y + depth, x + length * 0.72, y + depth - 1, x + length, y + depth);
  }
  line(c, "#a9b8b437", 1, 0, y + 1, CHUNK, y + 1);
}

function seaStack(c, x, y, width, height, r) {
  const top = y - height;
  const edge = [
    x, y + 3, x + width * 0.13, y - height * 0.17, x + width * 0.22, top + height * 0.39,
    x + width * 0.44, top, x + width * 0.62, top + height * 0.17, x + width * 0.77, y - height * 0.35,
    x + width * 0.90, y - height * 0.11, x + width, y + 3,
  ];
  c.save();
  polygon(c, gradient(c, top, y + 3, "#536a74", "#2d4a57"), ...edge);
  c.clip();
  for (let i = 0; i < 7; i++) {
    const xx = x + 7 + i * (width - 13) / 7;
    const shift = r() * 18;
    line(c, i % 2 ? "#96a6a338" : "#1c364567", 1 + r() * 2, xx + shift, top, xx, y);
  }
  for (let i = 0; i < 18; i++) {
    const xx = x + r() * width;
    const yy = top + r() * height;
    line(c, "#8ca2a33b", 0.8, xx, yy, xx + 2 + r() * 9, yy + 2);
  }
  c.restore();
  line(c, "#a4b9b456", 1, x - 5, y + 3, x + width * 0.39, y + 4, x + width * 0.63, y + 2, x + width + 9, y + 3);
}

function lighthouse(c, x, base, r) {
  const top = base - 235;
  const lightY = top - 8;
  const glow = c.createRadialGradient(x, lightY, 2, x, lightY, 81);
  glow.addColorStop(0, "#ffda8f75");
  glow.addColorStop(1, "#eebd7300");
  disk(c, glow, x, lightY, 81, 55);
  const beam = c.createLinearGradient(x, lightY, x + 401, lightY - 38);
  beam.addColorStop(0, "#ffe4a745");
  beam.addColorStop(1, "#ffe4a700");
  polygon(c, beam, x + 7, lightY - 5, x + 401, lightY - 57, x + 401, lightY - 16, x + 7, lightY + 4);
  const face = c.createLinearGradient(x - 34, 0, x + 34, 0);
  face.addColorStop(0, "#4e6469");
  face.addColorStop(0.34, "#abb1a6");
  face.addColorStop(0.61, "#859397");
  face.addColorStop(1, "#394952");
  c.save();
  polygon(c, face, x - 19, top + 8, x + 20, top + 8, x + 33, base, x - 35, base);
  c.clip();
  for (const y of [top + 35, top + 127]) {
    const band = c.createLinearGradient(x - 30, 0, x + 30, 0);
    band.addColorStop(0, "#4c4149");
    band.addColorStop(0.43, "#8c6963");
    band.addColorStop(1, "#54454d");
    c.fillStyle = band;
    c.fillRect(x - 36, y, 72, 31);
  }
  for (let y = top + 12; y < base; y += 9) {
    line(c, "#253b4654", 1, x - 36, y, x + 36, y);
    for (let i = 0; i < 5; i++) {
      const xx = x - 36 + r() * 72;
      line(c, "#c3c4b335", 0.7, xx, y + 2, xx + 2 + r() * 9, y + 2);
    }
  }
  c.restore();
  for (const y of [top + 81, top + 165, base - 30]) {
    c.fillStyle = "#182932";
    c.fillRect(x - 5, y, 11, 17);
    c.fillStyle = "#d8aa6a";
    c.fillRect(x - 2, y + 3, 5, 11);
    line(c, "#364650", 1, x - 4, y + 8, x + 6, y + 8);
  }
  c.fillStyle = "#263a42";
  c.fillRect(x - 31, top + 7, 62, 7);
  line(c, "#9daca3", 1.4, x - 29, top - 3, x + 29, top - 3);
  for (let i = -29; i <= 30; i += 7) line(c, "#718a8e", 1, x + i, top - 3, x + i, top + 8);
  c.fillStyle = gradient(c, top - 23, top + 7, "#b28552", "#ffd688");
  c.fillRect(x - 17, top - 23, 34, 29);
  disk(c, "#fff0b1", x, lightY, 6, 8);
  for (let i = -18; i <= 18; i += 9) line(c, "#3d3f43", 2, x + i, top - 23, x + i, top + 7);
  polygon(c, "#273943", x - 24, top - 22, x - 20, top - 28, x, top - 40, x + 20, top - 28, x + 24, top - 22);
  line(c, "#9faaa3", 1.4, x - 22, top - 24, x, top - 38, x + 20, top - 26);
  line(c, "#697c7e", 1.5, x, top - 40, x, top - 52);
  disk(c, "#a5a491", x, top - 51, 2.4);
}

function fishingBoat(c, x, y, w, r) {
  disk(c, "#152b3768", x + w * 0.46, y + 14, w * 0.60, 7);
  polygon(c, gradient(c, y - 10, y + 17, "#6e7774", "#293b47"),
    x, y - 7, x + w * 0.38, y - 3, x + w * 0.74, y - 6, x + w, y - 13, x + w * 0.87, y + 9, x + w * 0.72, y + 16, x + 14, y + 13);
  line(c, "#9ca59a", 1.6, x, y - 7, x + w * 0.38, y - 3, x + w * 0.74, y - 6, x + w, y - 13);
  line(c, "#8b6860", 2, x + 9, y + 5, x + w * 0.80, y + 5, x + w - 7, y - 5);
  const cabin = x + w * 0.35;
  polygon(c, "#626e71", cabin - 14, y - 27, cabin + 21, y - 29, cabin + 32, y - 8, cabin - 14, y - 5);
  line(c, "#293745", 3, cabin - 17, y - 28, cabin + 23, y - 30);
  for (let i = 0; i < 3; i++) {
    c.fillStyle = i === 1 ? "#be9c69" : "#304a56";
    c.fillRect(cabin - 9 + i * 10, y - 23, 8, 8);
  }
  line(c, "#738581", 2.3, cabin + 1, y - 30, cabin - 1, y - 100);
  line(c, "#74868495", 0.8, x + 8, y - 8, cabin - 1, y - 96, x + w - 4, y - 12);
  line(c, "#68787a", 1.7, cabin - 25, y - 59, cabin + 19, y - 65);
  polygon(c, "#927265", cabin, y - 96, cabin + 16, y - 95, cabin + 13, y - 89, cabin, y - 91);
  for (let i = 0; i < 19; i++) {
    const dx = 5 + r() * (w - 14);
    line(c, i % 2 ? "#94aa9e44" : "#122c3b4a", 1, x + dx, y + 17 + i * 1.9, x + dx + 8 + r() * 18, y + 17 + i * 1.9);
  }
}

function harbor(c, index, r, tile) {
  if (index < 2) {
    const y = index === 0 ? 420 : 430;
    const start = index === 0 ? 255 : 94 + r() * 135;
    const width = index === 0 ? 322 : 345;
    const coast = [start, y];
    for (let dx = 13; dx < width; dx += 15) {
      const rise = Math.sin(dx / width * PI) ** 1.4;
      coast.push(start + dx, y - rise * (22 + r() * (index === 0 ? 28 : 49)));
    }
    coast.push(start + width, y);
    polygon(c, gradient(c, y - 79, y + 7, index === 0 ? "#556875" : "#4a616d", "#617880"),
      ...coast, start + width, y + 7, start, y + 7);
    return;
  }
  if (index === 2) {
    seaTexture(c, 429, r);
    const start = 65 + r() * 96;
    seaStack(c, start, 492, 115 + r() * 53, 38 + r() * 42, r);
    seaStack(c, start + 113, 516, 94 + r() * 63, 23 + r() * 29, r);
    if (tile % 2 === 0) seaStack(c, 463, 506, 127, 42, r);
    return;
  }
  if (index === 3 && tile === 15) {
    polygon(c, gradient(c, 500, 618, "#4c555a", "#233b49"),
      0, 598, 19, 568, 63, 559, 109, 528, 153, 525, 175, 548, 236, 557, 287, 582, 348, 598, 310, 617, 0, 617);
    stone(c, 34, 549, 181, 56, r, "#465862");
    stone(c, 57, 535, 145, 17, r, "#576a70");
    lighthouse(c, 126, 535, r);
    return;
  }
  if (index === 3) {
    const shore = tile % 2 === 0;
    if (shore) {
      const start = 107 + r() * 42;
      stone(c, start, 530, 267, 66, r, "#395461");
      c.fillStyle = "#62787c";
      c.fillRect(start - 4, 527, 275, 5);
      for (let x = start + 11; x < start + 263; x += 27) {
        line(c, "#263e48", 2, x, 529, x, 514);
      }
      line(c, "#4d656c", 1.5, start + 9, 514, start + 257, 514);
    }
    return;
  }
  if (index === 4) {
    const berth = tile % 2 === 0 ? 31 : 271;
    const y = 588;
    for (let i = 0; i < 28; i++) {
      const x = berth - 19 + r() * 258;
      line(c, "#8faca64b", 1.1, x, y + 4 + i * 2.5, x + 9 + r() * 28, y + 4 + i * 2.5);
    }
    fishingBoat(c, berth + 20, y - 6, 161, r);
    const dock = tile % 2 === 0 ? 261 : 14;
    for (let x = dock + 5; x < dock + 303; x += 67) {
      c.fillStyle = "#303b41";
      c.fillRect(x, y + 5, 10, 65);
      line(c, "#6f7975", 1.3, x + 1, y + 9, x + 1, y + 58);
      line(c, "#253841", 4, x + 6, y + 45, x + 62, y + 19);
    }
    polygon(c, "#655c55", dock - 8, y, dock + 306, y, dock + 314, y + 13, dock - 3, y + 13);
    c.fillStyle = "#373e42";
    c.fillRect(dock - 3, y + 13, 317, 6);
    for (let x = dock; x < dock + 306; x += 13 + r() * 4) {
      line(c, "#9d8b744f", 0.8, x, y + 1, x + 4, y + 12);
      disk(c, "#282f36", x + 1, y + 5, 0.9);
    }
    const rack = dock + 108;
    line(c, "#676a60", 3, rack, y + 3, rack, y - 53, rack + 62, y - 53, rack + 62, y + 2);
    c.save();
    polygon(c, "#34464a80", rack, y - 53, rack + 62, y - 53, rack + 49, y - 11, rack + 19, y - 8);
    c.clip();
    for (let i = -35; i <= 69; i += 7) {
      line(c, "#9a907d77", 0.8, rack + i, y - 54, rack + i + 37, y - 5);
      line(c, "#9a907d77", 0.8, rack + i, y - 54, rack + i - 37, y - 5);
    }
    c.restore();
    return;
  }
  for (let x = 29; x < CHUNK; x += 106 + r() * 52) {
    const y = 794 + r() * 21;
    line(c, "#222f3b", 7, x, y, x - 5, y - 23);
    line(c, "#6c766c", 2, x - 6, y - 22, x - 2, y - 21);
    line(c, "#4e5e5e", 1.3, x - 4, y - 18, x + 21, y - 10, x + 39, y - 12);
  }
}

function clockFace(c, x, y) {
  disk(c, "#20313a", x, y, 26);
  disk(c, "#ad9874", x, y, 23);
  disk(c, gradient(c, y - 20, y + 20, "#d5c4a0", "#8d8677"), x, y, 20);
  for (let i = 0; i < 12; i++) {
    const angle = i * PI / 6;
    const dx = Math.sin(angle), dy = Math.cos(angle);
    line(c, "#45423f", i % 3 === 0 ? 2 : 1, x + dx * 14, y + dy * 14, x + dx * 18, y + dy * 18);
  }
  line(c, "#3c3b3b", 2, x + 9, y - 11, x, y, x - 9, y - 4);
  disk(c, "#3c3b3b", x, y, 2.5);
}

function stationWindow(c, x, top, w, h, light) {
  c.beginPath();
  c.moveTo(x, top + h);
  c.lineTo(x, top + w * 0.55);
  c.quadraticCurveTo(x + w * 0.10, top + 2, x + w * 0.5, top);
  c.quadraticCurveTo(x + w * 0.90, top + 2, x + w, top + w * 0.55);
  c.lineTo(x + w, top + h);
  c.closePath();
  c.fillStyle = gradient(c, top, top + h, light ? "#796555" : "#52616d", light ? "#c39a68" : "#304451");
  c.fill();
  c.strokeStyle = "#29343f";
  c.lineWidth = 3;
  c.stroke();
  line(c, "#333c43", 2, x + w / 2, top + 1, x + w / 2, top + h);
  line(c, "#39434b", 1.6, x, top + h * 0.43, x + w, top + h * 0.43);
  line(c, "#39434b", 1.6, x, top + h * 0.73, x + w, top + h * 0.73);
}

function trainHall(c, x, y, r) {
  stone(c, x - 68, y - 95, 443, 132, r, "#4b4c56");
  for (let i = 0; i < 7; i++) {
    const xx = x - 55 + i * 61;
    stationWindow(c, xx, y - 85, 32, 90, i % 3 !== 2);
    c.fillStyle = "#6b6365";
    c.fillRect(xx - 7, y - 92, 3, 102);
  }
  const span = 318;
  const rise = 123;
  const roof = (xx) => y - 28 - Math.sqrt(Math.max(0, 1 - ((xx - x - span / 2) / (span / 2)) ** 2)) * rise;
  const outline = [];
  for (let i = 0; i <= 30; i++) {
    const xx = x + (i * span) / 30;
    outline.push(xx, roof(xx));
  }
  polygon(c, gradient(c, y - rise - 30, y + 22, "#657582", "#354653"), ...outline, x + span, y + 19, x, y + 19);
  c.save();
  c.clip();
  for (let i = 0; i <= 24; i++) {
    const xx = x + i * 13.25;
    line(c, "#8e9da286", 1, xx, roof(xx), xx + 2, y + 19);
    if (i % 3 === 0) line(c, "#2c3c49", 3, xx, roof(xx), xx, y + 19);
  }
  for (let yy = y - 132; yy < y + 20; yy += 16) line(c, "#293a49a3", 1.2, x, yy, x + span, yy);
  for (let i = 1; i < 13; i++) {
    const xx = x + 25 * i;
    line(c, "#73818a8f", 0.85, xx, y - 40, xx + 17, y - 61);
  }
  c.restore();
  line(c, "#273643", 8, ...outline);
  line(c, "#a8a99d", 1.7, ...outline);
  line(c, "#283b45", 5, x, y - 31, x + span, y - 31);
  for (let xx = x; xx + 38 <= x + span; xx += 38) {
    line(c, "#273a47", 2, xx, y - 30, xx + 19, y - 12, xx + 38, y - 30);
  }
  line(c, "#a0a297", 1.2, x, y - 13, x + span, y - 13);
  clockFace(c, x + span / 2, y - 89);
  for (const xx of [x, x + span]) {
    stone(c, xx - 12, y - 30, 24, 62, r, "#555761");
    line(c, "#8c827d", 1.5, xx - 13, y - 29, xx + 13, y - 29);
  }
}

function carriage(c, x, y, w, r) {
  const frame = "#222d38";
  disk(c, "#19263180", x + w * 0.5, y + 12, w * 0.56, 9);
  for (const xx of [x + 25, x + 47, x + w - 25, x + w - 47]) {
    disk(c, frame, xx, y + 5, 9);
    disk(c, "#6a6667", xx, y + 5, 3.5);
  }
  c.fillStyle = gradient(c, y - 54, y, "#67817b", "#384f55");
  c.fillRect(x, y - 57, w, 57);
  c.fillStyle = gradient(c, y - 67, y - 55, "#797681", "#343a47");
  c.beginPath();
  c.roundRect(x - 5, y - 66, w + 10, 12, [12, 12, 2, 2]);
  c.fill();
  for (let xx = x + 14; xx + 18 < x + w - 7; xx += 27) {
    c.fillStyle = "#2c3d44";
    c.fillRect(xx, y - 47, 21, 26);
    c.fillStyle = r() > 0.45 ? gradient(c, y - 44, y - 23, "#825c52", "#c89a66") : "#465765";
    c.fillRect(xx + 2, y - 44, 17, 21);
    line(c, "#483f42", 1.5, xx + 10, y - 44, xx + 10, y - 23);
  }
  line(c, "#9a866d", 1.2, x, y - 16, x + w, y - 16);
  line(c, frame, 2.4, x, y, x + w, y);
  line(c, "#81968b", 1.4, x + 5, y - 49, x + 5, y - 4);
  line(c, "#81968b", 1.4, x + w - 5, y - 49, x + w - 5, y - 4);
}

function stationLamp(c, x, y) {
  const halo = c.createRadialGradient(x, y, 2, x, y, 27);
  halo.addColorStop(0, "#ffcc7975");
  halo.addColorStop(1, "#db986500");
  disk(c, halo, x, y, 27);
  line(c, "#403b3b", 2, x, y - 13, x, y - 2);
  polygon(c, "#62564a", x - 9, y - 1, x - 4, y - 6, x + 4, y - 6, x + 9, y - 1);
  polygon(c, "#deb589", x - 6, y, x + 6, y, x + 4, y + 9, x - 4, y + 9);
  line(c, "#a58b6f", 1.2, x - 4, y + 9, x + 4, y + 9);
}

function station(c, index, r, tile) {
  if (index < 2) {
    ridge(c, index, r, tile, index === 0 ? "#4c5063" : "#3e4c5d", index === 0 ? "#67697b" : "#535e70");
    return;
  }
  if (index === 2) {
    for (let x = r() * 26; x < CHUNK - 69; x += 87 + r() * 22) {
      const w = 57 + r() * 13, top = 416 + r() * 65, base = 559;
      c.fillStyle = gradient(c, top, base, "#50515e", "#425262");
      c.fillRect(x, top, w, base - top);
      polygon(c, "#4c505f", x - 5, top + 2, x + w * 0.30, top - 13, x + w + 5, top + 2);
      for (let y = top + 13; y < base - 14; y += 16) {
        for (let xx = x + 8; xx < x + w - 6; xx += 13) {
          c.fillStyle = r() < 0.3 ? "#958269" : "#3c4656";
          c.fillRect(xx, y, 6, 8);
        }
      }
    }
    return;
  }
  if (index === 3) {
    if (tile === 17) trainHall(c, 117, 524, r);
    const top = tile === 17 ? 511 : 465;
    const end = tile === 17 ? 615 : CHUNK;
    const start = tile === 17 ? 27 : 0;
    polygon(c, gradient(c, top - 17, top + 16, "#606572", "#3b4f5c"),
      start, top - 12, end, top - 12, end, top + 15, start, top + 15);
    line(c, "#899397", 1.3, start, top - 12, end, top - 12);
    line(c, "#293b47", 4, start, top + 15, end, top + 15);
    for (let x = start; x + 43 < end; x += 43) {
      line(c, "#273944", 2, x, top + 13, x + 21, top - 8, x + 43, top + 13);
      disk(c, "#90948e", x + 21, top - 8, 1.2);
    }
    for (let x = start + 20; x < end; x += 115) {
      line(c, "#253642", 6, x, top + 14, x, 614);
      line(c, "#798088", 1.2, x - 1, top + 15, x - 1, 613);
      line(c, "#2c404e", 2, x, top + 42, x + 26, top + 16);
      stationLamp(c, x + 27, top + 30);
    }
    stone(c, start, 598, end - start, 35, r, "#3b4651");
    line(c, "#85847f", 2.5, start, 599, end, 599);
    return;
  }
  if (index === 4) {
    const y = 583;
    const start = tile % 2 === 0 ? 24 : 159;
    c.fillStyle = gradient(c, y + 20, 834, "#3d4752", "#2a3342");
    c.fillRect(0, y + 21, CHUNK, 834 - y - 21);
    for (let i = 0; i < 265; i++) {
      const x = r() * CHUNK, yy = y + 21 + r() * 228;
      disk(c, i % 3 === 0 ? "#8f85804b" : "#202e3b50", x, yy, 0.7 + r() * 2.8, 0.5 + r() * 1.1);
    }
    carriage(c, start, y, 182, r);
    carriage(c, start + 194, y, 212, r);
    for (const bed of [y + 10, y + 61, y + 131]) {
      c.fillStyle = gradient(c, bed - 4, bed + 23, "#45525a", "#273a48");
      c.fillRect(0, bed - 4, CHUNK, 27);
      for (let x = 0; x < CHUNK; x += 16) {
        line(c, "#666365", 2.6, x + 6, bed - 1, x, bed + 18);
        for (let i = 0; i < 3; i++) disk(c, "#7b7e7655", x + r() * 15, bed + r() * 24, 0.8 + r());
      }
      line(c, "#89918b", 1.6, 0, bed + 1, CHUNK, bed + 1);
      line(c, "#717f83", 2, 0, bed + 14, CHUNK, bed + 14);
    }
    return;
  }
  for (let x = 8; x < CHUNK; x += 47) {
    line(c, "#202e3a", 3, x, 788, x + 15, 818);
    line(c, "#647172", 1, x + 1, 789, x + 16, 817);
  }
  line(c, "#212d37", 6, 0, 792, CHUNK, 792);
  line(c, "#636f71", 1.2, 0, 789, CHUNK, 789);
}

function drawZone(c, zone, index, tile) {
  const r = random((tile + 100) * 3571 + index * 1901 + zone * 9841);
  switch (zone) {
    case 0: return canal(c, index, r, tile);
    case 1: return greenhouse(c, index, r);
    case 2: return cave(c, index, r, tile);
    case 3: return mountain(c, index, r, tile);
    case 4: return mountain(c, index, r, tile, true);
    case 5: return harbor(c, index, r, tile);
    case 6: return station(c, index, r, tile);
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
    const storm = weights.harbor ?? 0;
    const caveShade = (1 - (weights.cave ?? 0) * 0.9) * (1 - storm * 0.64);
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
    const observatory = weights.observatory ?? 0;
    const moonFade = 0.63 + observatory * 0.20;
    c.globalAlpha *= moonFade;
    const radius = 23 + observatory * 9;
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
    if (storm > 0) {
      c.globalAlpha = storm;
      const bank = c.createLinearGradient(0, 29, 0, 390);
      bank.addColorStop(0, "#181e2d00");
      bank.addColorStop(0.35, "#1a283a83");
      bank.addColorStop(0.81, "#40556954");
      bank.addColorStop(1, "#485f7200");
      c.fillStyle = bank;
      c.fillRect(0, 29, w, 361);
      const wind = camera.x * 0.034 + (this.reduced ? 0 : time * 10);
      for (let i = 0; i < 29; i++) {
        const x = ((i * 181 - wind) % 1470 + 1470) % 1470;
        const y = 93 + r() * 284;
        const width = 65 + r() * 166;
        const cloud = c.createLinearGradient(x, 0, x + width, 0);
        cloud.addColorStop(0, "#6a7e8b00");
        cloud.addColorStop(0.41, i % 3 === 0 ? "#8895a438" : "#18263760");
        cloud.addColorStop(1, "#34495700");
        c.fillStyle = cloud;
        c.beginPath();
        c.ellipse(x + width * 0.5, y, width * 0.54, 2 + r() * 9, -0.07, 0, 2 * PI);
        c.fill();
      }
    }
    if (observatory > 0) {
      c.globalAlpha = observatory * 0.57;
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
          if (this.cache.size >= 72) this.cache.delete(this.cache.keys().next().value);
          this.cache.set(key, buffer);
        }
        c.drawImage(buffer, tile * CHUNK - left, y + top);
      }
    }
    c.restore();
  }
}
