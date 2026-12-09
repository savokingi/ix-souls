import { chromium } from "playwright";
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1540, height: 1120 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/__motion-audit", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><body style="margin:0;background:#081324"><canvas id="sheet" width="1540" height="1120"></canvas>',
    }),
  );
  await page.goto("http://localhost:4173/__motion-audit");
  const metrics = await page.evaluate(async () => {
    const { createPlayer, stepPlayer } = await import("/src/physics.js");
    const { updateCatRig, drawCat, drawCatContour } =
      await import("/src/cat.js");
    const { sampleCatPose } = await import("/src/cat-motion.js");
    const c = document.querySelector("canvas").getContext("2d");
    const floor = { id: 0, x: 0, w: 12000, y: 120 };
    const dt = 1 / 120,
      sw = new Set(),
      rows = [];
    function advance(p, input, platforms = [floor], context = {}) {
      const events = stepPlayer(p, input, dt, platforms, sw);
      updateCatRig(p, dt, {
        input,
        events,
        platforms,
        switches: sw,
        ...context,
      });
    }
    function sample(p) {
      return structuredClone(p);
    }
    function gait(name, input, frames) {
      const p = createPlayer(1000, 120),
        samples = [];
      for (let f = 0; f < 180; f++) advance(p, input);
      for (let f = 0; f <= frames; f++) {
        advance(p, input);
        if (f % Math.round(frames / 6) === 0) samples.push(sample(p));
      }
      rows.push({ name, samples: samples.slice(0, 7) });
    }
    gait("Шаг · последовательные опоры", { right: true }, 60);
    gait("Бег · сгибание и разгибание спины", { right: true, run: true }, 48);
    const turn = createPlayer(1000, 120),
      turns = [];
    for (let f = 0; f < 160; f++) advance(turn, { right: true, run: true });
    for (let f = 0; f < 100; f++) {
      advance(turn, { left: true, run: true });
      if ([0, 10, 20, 30, 40, 55, 80].includes(f)) turns.push(sample(turn));
    }
    rows.push({
      name: "Разворот · торможение и перестановка лап",
      samples: turns,
    });
    const jump = createPlayer(1000, 120),
      jumps = [];
    for (let f = 0; f < 90; f++) advance(jump, { right: true });
    for (let f = 0; f < 115; f++) {
      advance(jump, { right: true, jump: f < 80, jumpPressed: f === 0 });
      if ([0, 8, 24, 46, 70, 94, 105].includes(f)) jumps.push(sample(jump));
    }
    rows.push({
      name: "Прыжок · толчок, группировка, передние лапы, амортизация",
      samples: jumps,
    });
    const roof = { id: 1, x: 300, w: 400, y: 120 };
    const climb = Object.assign(createPlayer(273, 127), {
        grounded: false,
        motion: "air",
        vx: 200,
        vy: 80,
        coyote: 0,
      }),
      climbs = [];
    advance(climb, { right: true }, [roof]);
    for (let f = 0; f < 25; f++) advance(climb, {}, [roof]);
    climbs.push(sample(climb));
    for (let f = 0; f < 90; f++) {
      advance(climb, { jumpPressed: f === 0, jump: f === 0 }, [roof]);
      if ([8, 20, 34, 48, 62, 80].includes(f)) climbs.push(sample(climb));
    }
    rows.push({
      name: "Зацеп и подъём · перенос веса по опорам",
      samples: climbs,
    });
    c.fillStyle = "#081324";
    c.fillRect(0, 0, 1540, 1120);
    rows.forEach(({ name, samples }, row) => {
      const y = row * 220;
      c.fillStyle = "#a1b5cc";
      c.font = "15px Arial";
      c.fillText(name, 22, y + 24);
      samples.forEach((p, col) => {
        const x = col * 220 + 110,
          base = y + 185,
          pose = sampleCatPose(p, p.rig.elapsed);
        c.save();
        c.translate(x, base);
        c.scale(1.75, 1.75);
        c.translate(-p.x, -p.y);
        drawCat(c, p, p.rig.elapsed);
        c.restore();
        c.fillStyle = "#607b95";
        c.font = "11px Arial";
        c.fillText(`${p.rig.gait} / ${p.rig.mode}`, x - 60, y + 210);
        for (const [i, paw] of pose.feet.entries()) {
          c.fillStyle = paw.stance ? "#a1d1bc" : "#203d56";
          c.fillRect(x - 18 + i * 10, y + 198, 5, 3);
        }
      });
    });
    // Detect detached paws, heads and tails in the composited opaque silhouette.
    const mask = document.createElement("canvas");
    mask.width = 540;
    mask.height = 480;
    const m = mask.getContext("2d", { willReadFrequently: true });
    let disconnected = 0;
    const defects = [];
    for (const { name, samples } of rows)
      for (const [frame, p] of samples.entries()) {
        m.setTransform(1, 0, 0, 1, 0, 0);
        m.clearRect(0, 0, 540, 480);
        m.setTransform(2, 0, 0, 2, 264 - p.x * 2, 224 - p.y * 2);
        drawCatContour(m, p, p.rig.elapsed);
        const pixels = m.getImageData(0, 0, 540, 480).data,
          seen = new Uint8Array(540 * 480),
          sizes = [],
          centers = [];
        for (let index = 0; index < seen.length; index++) {
          if (seen[index] || pixels[index * 4 + 3] < 250) continue;
          const queue = [index];
          seen[index] = 1;
          let count = 0,
            sumX = 0,
            sumY = 0;
          for (let q = 0; q < queue.length; q++) {
            const n = queue[q],
              x = n % 540;
            count++;
            sumX += x;
            sumY += Math.floor(n / 540);
            for (const next of [
              x > 0 ? n - 1 : -1,
              x < 539 ? n + 1 : -1,
              n - 540,
              n + 540,
            ]) {
              if (
                next < 0 ||
                next >= seen.length ||
                seen[next] ||
                pixels[next * 4 + 3] < 250
              )
                continue;
              seen[next] = 1;
              queue.push(next);
            }
          }
          if (count > 8) {
            sizes.push(count);
            centers.push({
              x: (sumX / count - 264) / 2,
              y: (sumY / count - 224) / 2,
            });
          }
        }
        if (sizes.length !== 1) {
          disconnected++;
          defects.push({
            name,
            frame,
            sizes,
            centers,
            pose: sampleCatPose(p, p.rig.elapsed),
          });
        }
      }
    // Keep an actual motion preview available for the video and browser audit.
    window.motionAudit = {
      createPlayer,
      advance,
      drawCat,
      sampleCatPose,
      floor,
    };
    return {
      rows: rows.length,
      frames: rows.reduce((n, r) => n + r.samples.length, 0),
      disconnected,
      defects,
    };
  });
  if (metrics.defects.length) console.log(JSON.stringify(metrics.defects));
  assert.equal(
    metrics.disconnected,
    0,
    "Every sampled cat must have one connected opaque silhouette",
  );
  await page.screenshot({ path: "docs/motion-audit.png" });
  const data = await page.evaluate(async () => {
    const { createPlayer, advance, drawCat, floor } = window.motionAudit;
    const canvas = document.querySelector("canvas");
    canvas.width = 960;
    canvas.height = 420;
    const c = canvas.getContext("2d"),
      chunks = [];
    const mimeType = "video/webm;codecs=vp9";
    const recorder = new MediaRecorder(canvas.captureStream(60), {
      mimeType,
      videoBitsPerSecond: 3500000,
    });
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    const finished = new Promise((resolve) => (recorder.onstop = resolve));
    const p = createPlayer(1000, floor.y);
    recorder.start();
    for (let f = 0; f < 780; f++) {
      const left = f >= 420 && f < 560;
      const input = {
        right: !left && f < 690,
        left,
        run: f >= 210 && f < 560,
        slow: f >= 690,
        jump: f >= 580 && f < 620,
        jumpPressed: f === 580,
      };
      advance(p, input);
      advance(p, { ...input, jumpPressed: false });
      c.fillStyle = "#081324";
      c.fillRect(0, 0, 960, 420);
      c.strokeStyle = "#34495c";
      c.beginPath();
      c.moveTo(0, 295);
      c.lineTo(960, 295);
      c.stroke();
      // Ground marks make sliding visible while the camera follows the cat.
      for (let x = Math.floor((p.x - 250) / 80) * 80; x < p.x + 500; x += 80) {
        c.fillStyle = "#3d566d";
        c.fillRect(320 + x - p.x, 295, 18, 2);
      }
      c.fillStyle = "#a1b5cc";
      c.font = "18px Arial";
      c.fillText("IX SOULS · " + p.rig.gait + " · " + p.rig.mode, 30, 40);
      c.save();
      c.translate(420, 295);
      c.scale(2.4, 2.4);
      c.translate(-p.x, -floor.y);
      drawCat(c, p, p.rig.elapsed);
      c.restore();
      await new Promise(requestAnimationFrame);
    }
    recorder.stop();
    await finished;
    const bytes = new Uint8Array(
      await new Blob(chunks, { type: mimeType }).arrayBuffer(),
    );
    let binary = "";
    for (let i = 0; i < bytes.length; i += 16384)
      binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
    return btoa(binary);
  });
  await writeFile("docs/cat-motion.webm", Buffer.from(data, "base64"));
  if (errors.length) throw Error(errors.join("\n"));
  console.log(
    "PASS animated visual audit",
    metrics,
    "and 13-second motion recording; no browser exceptions.",
  );
} finally {
  await browser.close();
}
