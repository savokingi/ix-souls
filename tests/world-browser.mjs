import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // A same-origin document without the game's animation loop: exercise the
  // production renderer directly at exact coordinates and camera positions.
  await page.goto("http://localhost:4173/src/math.js");
  const regression = await page.evaluate(async () => {
    const { WorldRenderer } = await import("/src/world.js");
    const { CHAPTERS, REGIONS, createLevel } = await import("/src/level.js");
    const { createPlayer } = await import("/src/physics.js");
    const { drawCat, updateCatRig } = await import("/src/cat.js");
    const canvas = document.createElement("canvas");
    canvas.id = "preview"; canvas.width = 1440; canvas.height = 900;
    document.body.replaceChildren(canvas);
    document.body.style.cssText = "margin:0;overflow:hidden;background:#07101d";
    canvas.style.cssText = "width:100vw;height:100vh;display:block";
    const c = canvas.getContext("2d", { willReadFrequently: true });
    const level = createLevel(), world = new WorldRenderer();
    const stateAt = (x) => {
      const surface = level.platforms.find((s) => !s.optional && x >= s.x && x <= s.x + s.w);
      const player = createPlayer(x, surface?.y ?? 550);
      updateCatRig(player, 1 / 120);
      return { player, level, menu: false, mode: "playing", switches: new Set(["bell", "tree"]), collected: new Set(), checkpoint: level.checkpoints[0], particles: [] };
    };
    window.paintWorld = (x, width = 1280, cameraY = 0) => {
      const state = stateAt(x), view = { w: width, h: 760, time: 12, camera: { x: x - width * 0.36, y: cameraY } };
      c.setTransform(canvas.width / width, 0, 0, canvas.height / 760, 0, 0);
      world.draw(c, view, state);
      c.save(); c.translate(-view.camera.x, -view.camera.y);
      drawCat(c, state.player, 12); c.restore(); world.foreground(c, view, state);
    };
    const probe = new WorldRenderer();
    const colors = REGIONS.map((_, i) => [31 + i * 19, 53 + i * 11, 77 + i * 7]);
    probe.environment.sky = () => {};
    probe.scenery = (ctx, view, _state, key) => {
      ctx.fillStyle = "rgb(" + colors[REGIONS.indexOf(key)] + ")";
      ctx.fillRect(0, 0, view.w, view.h);
    };
    const failures = [];
    for (let i = 1; i < CHAPTERS.length; i++) {
      const view = { w: 1280, h: 760, time: 1, camera: { x: CHAPTERS[i].x - 640, y: 0 } };
      c.setTransform(1, 0, 0, 1, 0, 0);
      probe.draw(c, view, stateAt(CHAPTERS[i].x));
      for (const [px, expected] of [[450, colors[i - 1]], [830, colors[i]]]) {
        const pixel = [...c.getImageData(px, 200, 1, 1).data].slice(0, 3);
        if (pixel.some((v, j) => v !== expected[j])) failures.push({ i, px, pixel, expected });
      }
    }
    let homeLayers = 0;
    world.environment.layer = new Proxy(world.environment.layer, {
      apply(target, receiver, args) {
        if (args[4].home) homeLayers++;
        return Reflect.apply(target, receiver, args);
      },
    });
    window.paintWorld(26550);
    let stageFailures = 0;
    const renderScene = world.scenery;
    for (const key of REGIONS) {
      const state = stateAt(1700);
      state.level = { ...level, region: key, end: 3000 };
      world.scenery = (ctx, view, scene, actual) => {
        if (actual !== key) stageFailures++;
        return renderScene.call(world, ctx, view, scene, actual);
      };
      world.draw(c, { w: 1280, h: 760, time: 12, camera: { x: 1200, y: 0 } }, state);
    }
    world.scenery = renderScene;
    return { failures, homeLayers, stageFailures };
  });
  assert.deepEqual(regression.failures, [], "Adjacent scenery remains opaque and confined to its location");
  assert.equal(regression.homeLayers, 0, "Home never draws a second mountain scene over the city");
  assert.equal(regression.stageFailures, 0, "Standalone stages use their declared location at local coordinates");
  const locations = [["city", 1700], ["bridge", 3700], ["forest", 6200], ["canal", 10100], ["garden", 12800], ["cave", 15450], ["observatory", 17500], ["harbor", 20020], ["station", 22850], ["home", 26550]];
  for (const [key, x] of locations) {
    await page.evaluate((x) => window.paintWorld(x), x);
    await page.locator("#preview").screenshot({ path: `docs/world-${key}-v4.png` });
  }
  for (const boundary of [5050, 8580, 23780]) {
    await page.evaluate((x) => window.paintWorld(x), boundary);
    await page.locator("#preview").screenshot({ path: `docs/world-transition-${boundary}-v4.png` });
  }
  // Check all boundaries with both upward and downward camera offsets.
  for (const width of [500, 2200]) {
    for (const [, x] of locations) {
      for (const y of [-130, 90]) await page.evaluate(([x, width, y]) => window.paintWorld(x, width, y), [x, width, y]);
    }
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => window.paintWorld(20020, 1645));
  await page.locator("#preview").screenshot({ path: "docs/world-harbor-mobile-v4.png" });
  assert.deepEqual(errors, [], "No renderer errors on desktop or mobile");
  console.log("PASS: isolated location geometry, no duplicate home background, 10 location captures, narrow/wide and vertical camera checks.");
} finally {
  await browser.close();
}
