import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
      viewport: { width: 1400, height: 900 },
    }),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:4173");
  await page.evaluate(async () => {
    const { createPlayer } = await import("./src/physics.js");
    const { updateCatRig, drawCat } = await import("./src/cat.js");
    document.body.innerHTML =
      '<canvas id="sheet" width="1400" height="900"></canvas>';
    const c = document.getElementById("sheet").getContext("2d");
    c.fillStyle = "#0c1b35";
    c.fillRect(0, 0, 1400, 900);
    const poses = [
      ["Сон", 0, { sleep: 1 }],
      ["Потягивание", 0, { stretch: 0.85 }],
      ["Тихий шаг", 100, {}],
      ["Рысь", 245, {}],
      ["Бег", 318, {}],
      ["Прыжок", 0, { air: true }],
      ["Зацеп", 0, { hang: true }],
      ["Подъём", 0, { climb: true }],
      ["Отдых", 0, { sit: true }],
    ];
    const models = [];
    poses.forEach(([name, speed, opt], i) => {
      const p = createPlayer(0, 0);
      p.vx = speed;
      if (opt.air) {
        p.grounded = false;
        p.motion = "air";
        p.vy = -250;
      }
      if (opt.hang || opt.climb) {
        p.grounded = false;
        p.motion = opt.hang ? "hang" : "climb";
        p.ledge = { x: 24, y: -52, dir: 1 };
        p.climbT = 0.38;
        if (opt.climb) p.ledge.y = -25;
      }
      if (opt.sit) p.sit = 1;
      for (let f = 0; f < 220; f++) {
        p.x += p.vx / 120;
        updateCatRig(p, 1 / 120, {
          sleep: opt.sleep || 0,
          stretch: opt.stretch || 0,
        });
      }
      models.push({ p, opt });
      const x = (i % 3) * 466.66,
        y = Math.floor(i / 3) * 300;
      c.save();
      c.translate(x + 240, y + 216);
      c.scale(2.4, 2.4);
      c.translate(-p.x, -p.y);
      drawCat(c, p, 3, opt);
      c.restore();
      c.fillStyle = "#98a8bf";
      c.font = "14px Arial";
      c.fillText(name, x + 24, y + 30);
    });
    window.catModels = models;
  });
  await page.screenshot({ path: "docs/cat-details-v3.png" });
  await page.setViewportSize({ width: 1120, height: 560 });
  await page.evaluate(async () => {
    const { drawCat } = await import("./src/cat.js");
    const canvas = document.querySelector("canvas");
    canvas.width = 1120;
    canvas.height = 560;
    const c = canvas.getContext("2d");
    c.fillStyle = "#08152c";
    c.fillRect(0, 0, 1120, 560);
    [
      [2, "Идёт"],
      [8, "Сидит"],
      [0, "Спит"],
      [1, "Потягивается"],
    ].forEach(([index, label], i) => {
      const { p, opt } = window.catModels[index],
        x = (i % 2) * 560,
        y = Math.floor(i / 2) * 280;
      c.fillStyle = "#99acc5";
      c.font = "15px Arial";
      c.fillText(label, x + 40, y + 35);
      c.save();
      c.translate(x + 300, y + 235);
      c.scale(2.6, 2.6);
      c.translate(-p.x, -p.y);
      drawCat(c, p, 3, opt);
      c.restore();
    });
  });
  await page.screenshot({ path: "docs/cat-contours.png" });
  await page.evaluate(async () => {
    const { drawCatContour } = await import("./src/cat.js");
    const canvas = document.querySelector("canvas"),
      c = canvas.getContext("2d");
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 1120, 560);
    [
      [2, "Шаг без свечения"],
      [8, "Отдых без свечения"],
      [0, "Сон"],
      [1, "Потягивание"],
    ].forEach(([index, label], i) => {
      const { p, opt } = window.catModels[index],
        x = (i % 2) * 560,
        y = Math.floor(i / 2) * 280;
      c.fillStyle = "#66717c";
      c.font = "15px Arial";
      c.fillText(label, x + 40, y + 35);
      c.save();
      c.filter = "brightness(0)";
      c.translate(x + 300, y + 235);
      c.scale(2.6, 2.6);
      c.translate(-p.x, -p.y);
      drawCatContour(c, p, 3, opt);
      c.restore();
    });
  });
  await page.screenshot({ path: "docs/cat-contour-check.png" });
  await page.setViewportSize({ width: 600, height: 500 });
  await page.evaluate(async () => {
    const { drawHead } = await import("./src/cat-art.js");
    document.body.innerHTML =
      '<canvas id="face" width="600" height="500"></canvas>';
    const c = document.getElementById("face").getContext("2d");
    c.fillStyle = "#0c1b35";
    c.fillRect(0, 0, 600, 500);
    c.translate(270, 300);
    c.scale(10, 10);
    drawHead(c, {
      x: 0,
      y: 0,
      angle: 0,
      sleep: 0,
      hang: 0,
      time: 3,
      moving: false,
    });
  });
  await page.screenshot({ path: "docs/cat-face-v3.png" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("http://localhost:4173");
  await page.screenshot({ path: "docs/menu-desktop.png" });
  await page.click("#start");
  await page.waitForFunction(() => window.ixSouls.state.mode === "playing");
  await page.keyboard.down("d");
  await page.waitForTimeout(600);
  await page.screenshot({ path: "docs/cat-in-game-v3.png" });
  await page.keyboard.up("d");
  const timing = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let samples = [],
          last = performance.now();
        function frame(t) {
          samples.push(t - last);
          last = t;
          if (samples.length < 120) requestAnimationFrame(frame);
          else {
            samples.sort((a, b) => a - b);
            resolve({ median: samples[60], p95: samples[114], frames: 120 });
          }
        }
        requestAnimationFrame(frame);
      }),
  );
  if (errors.length) throw Error(errors.join("\n"));
  console.log("Cat visual poses rendered; frame intervals (ms)", timing);
} finally {
  await browser.close();
}
