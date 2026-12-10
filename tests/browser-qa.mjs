import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createLevel } from "../src/level.js";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  hasTouch: false,
});
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
const state = () => page.evaluate(() => window.ixSouls.state);
try {
  await page.goto("http://localhost:4173/?legacy");
  await page.waitForFunction(() => window.ixSouls);
  await page.waitForFunction(() => window.ixSouls);
  await page.screenshot({ path: "docs/menu-desktop.png" });
  await page.click("#start");
  assert.equal((await state()).mode, "awakening");
  await page.waitForFunction(() => window.ixSouls.state.mode === "playing");
  assert.equal((await state()).mode, "playing");
  const start = await state();
  await page.keyboard.down("d");
  await page.waitForTimeout(450);
  await page.keyboard.up("d");
  assert.ok((await state()).x > start.x + 40, "Keyboard moves the cat");
  await page.keyboard.press("Escape");
  const paused = await state();
  await page.waitForTimeout(200);
  assert.equal((await state()).x, paused.x);
  assert.equal(paused.mode, "paused");
  await page.screenshot({ path: "docs/pause-desktop.png" });
  await page.click("#resume");
  const level = createLevel();
  const platforms = level.platforms.filter((s) => !s.optional);
  const home = level.interactions.find((o) => o.id === "home");
  const captures = new Set(),
    explored = new Set();
  let jumpUntil = 0,
    previousX = 0,
    falls = 0,
    completed = false;
  await page.keyboard.down("d");
  const deadline = Date.now() + 210000;
  while (Date.now() < deadline) {
    const s = await state();
    for (const [key, t] of [
      ["approach", 0.7],
      ["jump", 1.8],
      ["window", 2.6],
      ["inside", 3.8],
    ])
      if (s.mode === "homecoming" && s.cinemaTime > t && !captures.has(key)) {
        captures.add(key);
        await page.screenshot({ path: `docs/v2-home-${key}.png` });
      }
    if (s.mode === "ending") {
      completed = true;
      break;
    }
    if (s.x < previousX - 300) {
      falls++;
      console.log("fall", s.x);
    }
    previousX = s.x;
    if (jumpUntil && Date.now() > jumpUntil) {
      await page.keyboard.up("Space");
      jumpUntil = 0;
    }
    if (
      (s.x > 2920 && s.x < 3070 && !s.switches.includes("bell")) ||
      (s.x > 6660 && s.x < 6800 && !s.switches.includes("tree"))
    ) {
      await page.keyboard.press("e");
    }
    if (s.x > home.x - 60) {
      await page.keyboard.up("d");
      await page.keyboard.press("e");
    }
    const platform = platforms.find((p) => p.id === s.platform);
    for (const x of level.platforms.filter((p) => p.optional).map((p) => p.x - 65))
      if (
        s.grounded &&
        s.x >= x &&
        s.x < x + 60 &&
        !explored.has(x) &&
        !jumpUntil
      ) {
        await page.keyboard.down("Space");
        jumpUntil = Date.now() + 860;
        explored.add(x);
      }
    if (s.grounded && platform && !jumpUntil) {
      const next = platforms[platforms.indexOf(platform) + 1];
      if (
        next &&
        (next.x > platform.x + platform.w + 5 || next.y < platform.y - 5) &&
        s.x > platform.x + platform.w - 43
      ) {
        await page.keyboard.down("Space");
        jumpUntil = Date.now() + 860;
      }
    }
    for (const [key, x] of [
      ["rooftops", 1200],
      ["aqueduct", 3650],
      ["forest", 6000],
      ["return", 10000],
    ])
      if (s.x > x && !captures.has(key)) {
        captures.add(key);
        await page.screenshot({ path: `docs/game-${key}.png` });
        console.log("capture", key, Math.round(s.x));
      }
    await page.waitForTimeout(35);
  }
  assert.ok(
    completed,
    "Full route reaches its ending with real keyboard input",
  );
  assert.equal(
    (await state()).memories,
    level.memories.length,
    "All optional upper paths and memories are accessible",
  );
  assert.equal(falls, 0, "Route passed without falling");
  await page.screenshot({ path: "docs/ending-desktop.png" });
  console.log("Desktop completed", await state());
  const mobile = await browser.newContext({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const p = await mobile.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://localhost:4173/?legacy");
  await p.waitForFunction(() => window.ixSouls);
  await p.click("#start");
  await p.waitForFunction(() => window.ixSouls.state.mode === "playing");
  assert.equal(await p.locator("#touch").isVisible(), true);
  const x0 = await p.evaluate(() => window.ixSouls.state.x);
  const right = p.locator('[data-control="right"]');
  await right.dispatchEvent("pointerdown", {
    pointerId: 1,
    pointerType: "touch",
    bubbles: true,
  });
  await p.waitForTimeout(350);
  await right.dispatchEvent("pointerup", {
    pointerId: 1,
    pointerType: "touch",
    bubbles: true,
  });
  assert.ok(
    (await p.evaluate(() => window.ixSouls.state.x)) > x0 + 30,
    "Touch movement works",
  );
  await p.screenshot({ path: "docs/game-mobile.png" });
  await p.setViewportSize({ width: 390, height: 844 });
  assert.equal(await p.locator("#rotate").isVisible(), true);
  await p.screenshot({ path: "docs/portrait-mobile.png" });
  assert.deepEqual(errors, [], "No browser errors");
  console.log("Browser QA passed, no JS errors.");
} finally {
  await browser.close();
}
