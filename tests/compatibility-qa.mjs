import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:4173/?legacy");
  await page.waitForFunction(() => window.ixSouls);
  await page.click("#start");
  await page.waitForFunction(() => window.ixSouls.state.mode === "playing");
  const client = await context.newCDPSession(page);
  const right = await page.locator('[data-control="right"]').boundingBox(),
    jump = await page.locator('[data-control="jump"]').boundingBox();
  const point = (r, id) => ({
    x: r.x + r.width / 2,
    y: r.y + r.height / 2,
    radiusX: 5,
    radiusY: 5,
    id,
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point(right, 1)],
  });
  await page.waitForTimeout(300);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point(right, 1), point(jump, 2)],
  });
  await page.waitForTimeout(180);
  const airborne = await page.evaluate(() => window.ixSouls.state);
  assert.equal(airborne.grounded, false);
  assert.ok(airborne.x > 230);
  assert.ok(airborne.y < 520);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await page.waitForFunction(
    () => Math.abs(window.ixSouls.state.vx) < 1,
    null,
    { timeout: 1500 },
  );
  assert.ok(
    Math.abs((await page.evaluate(() => window.ixSouls.state)).vx) < 1,
    "Releasing touch stops motion",
  );
  await page.reload();
  await page.waitForFunction(() => window.ixSouls);
  assert.equal(await page.locator("#continue").isVisible(), true);
  await page.click("#continue");
  await page.waitForFunction(() => window.ixSouls.state.mode === "playing");
  assert.equal(
    (await page.evaluate(() => window.ixSouls.state)).mode,
    "playing",
  );
  // Continue consumes only validated persisted checkpoint data.
  await page.evaluate(() =>
    localStorage.setItem(
      "ix-souls-beta-v1",
      JSON.stringify({
        version: 1,
        cp: 2,
        collected: [0, 1, 2],
        switches: ["bell"],
      }),
    ),
  );
  await page.reload();
  await page.waitForFunction(() => window.ixSouls);
  await page.click("#continue");
  await page.waitForFunction(() => window.ixSouls.state.mode === "playing");
  const saved = await page.evaluate(() => window.ixSouls.state);
  assert.equal(saved.checkpoint, 5270);
  assert.equal(saved.memories, 3);
  assert.ok(saved.switches.includes("bell"));
  await page.waitForTimeout(4500);
  await page.screenshot({ path: "docs/forest-mobile-final.png" });
  const desktop = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  desktop.on("pageerror", (e) => errors.push(e.message));
  await desktop.goto("http://localhost:4173/?legacy");
  await desktop.waitForFunction(() => window.ixSouls);
  await desktop.evaluate(async () => {
    await navigator.serviceWorker.register("./sw.js");
    await navigator.serviceWorker.ready;
  });
  await desktop.reload();
  await desktop.waitForFunction(() => window.ixSouls);
  await desktop.waitForFunction(() => navigator.serviceWorker.controller);
  await desktop.context().setOffline(true);
  await desktop.reload();
  await desktop.waitForFunction(() => window.ixSouls);
  await desktop.waitForFunction(() => window.ixSouls);
  await desktop.click("#start");
  await desktop.waitForFunction(() => window.ixSouls.state.mode === "playing");
  assert.equal(
    (await desktop.evaluate(() => window.ixSouls.state)).mode,
    "playing",
  );
  await desktop.context().setOffline(false);
  await desktop.evaluate(() =>
    localStorage.setItem("ix-souls-beta-v1", "{invalid json"),
  );
  await desktop.reload();
  await desktop.waitForFunction(() => window.ixSouls);
  assert.equal(await desktop.locator("#continue").isVisible(), false);
  // Verify a narrow landscape phone: menu CTA remains inside the viewport.
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto("http://localhost:4173/?legacy");
  await page.waitForFunction(() => window.ixSouls);
  const cta = await page.locator("#start").boundingBox();
  assert.ok(cta.y + cta.height < 375);
  await page.screenshot({ path: "docs/menu-mobile-final.png" });
  assert.deepEqual(errors, []);
  console.log(
    "PASS: real simultaneous multi-touch, release, save/continue, checkpoint restore, corrupt-save recovery, offline reload, 667×375 layout.",
  );
} finally {
  await browser.close();
}
