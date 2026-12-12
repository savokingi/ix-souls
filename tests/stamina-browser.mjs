import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "msedge", headless: true });
const errors = [];
try {
  for (const legacy of [false, true]) {
    for (const mobile of [false, true]) {
      const context = await browser.newContext({
        viewport: mobile ? { width: 844, height: 390 } : { width: 1440, height: 900 },
        isMobile: mobile, hasTouch: mobile,
      });
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(error.message));
      await page.addInitScript(() => {
        const callbacks = new Map();
        let id = 0, time = performance.now() + 1;
        window.requestAnimationFrame = (callback) => { callbacks.set(++id, callback); return id; };
        window.cancelAnimationFrame = (key) => callbacks.delete(key);
        window.advanceFrames = (count) => {
          for (let frame = 0; frame < count; frame++) {
            time += 1000 / 120 + 0.00001;
            const next = [...callbacks.values()];
            callbacks.clear();
            for (const callback of next) callback(time);
          }
        };
      });
      await page.goto(`http://localhost:4173/${legacy ? "?legacy" : ""}`);
      await page.waitForFunction(() => window.ixSouls, null, { polling: 25 });
      const frames = (n) => page.evaluate((n) => window.advanceFrames(n), n);
      const state = () => page.evaluate(() => window.ixSouls.state);
      await frames(1);
      await page.click("#start");
      await frames(900);
      assert.equal((await state()).mode, "playing");
      if (mobile) assert.equal(await page.locator(".touch-move button").count(), 2);
      else await page.keyboard.down("Shift");

      const right = page.locator('[data-control="right"]');
      let touch;
      if (mobile) {
        const rect = await right.boundingBox();
        touch = await context.newCDPSession(page);
        await touch.send("Input.dispatchTouchEvent", {
          type: "touchStart", touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, id: 1 }],
        });
      } else await page.keyboard.down("d");
      await frames(20);
      assert.ok((await state()).vx > 0 && (await state()).vx < 100);
      if (mobile) {
        await frames(35);
        const walking = await state();
        assert.ok(walking.vx > 150 && walking.vx < 181);
        assert.equal(walking.stamina, 1);
        await frames(103);
      } else await frames(90);
      const running = await state();
      assert.ok(running.vx > 310);
      assert.ok(running.stamina < 1 && running.stamina > 0.95);
      const meter = page.locator("#stamina");
      assert.equal(await meter.isVisible(), true);
      assert.equal(await meter.getAttribute("aria-valuenow"), String(Math.round(running.stamina * 100)));
      const box = await meter.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= page.viewportSize().width);
      if (legacy) {
        const journey = await page.locator("#journey").boundingBox();
        assert.ok(box.y > journey.y + journey.height || box.x >= journey.x + journey.width);
      } else {
        assert.equal(await page.locator("#objective").isVisible(), false);
      }

      if (mobile) {
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await page.keyboard.up("d");
        await page.keyboard.up("Shift");
      }
      await frames(25);
      assert.equal((await state()).stamina, running.stamina, "a brief pause preserves accumulated effort");
      if (mobile) await page.locator("#pause").tap();
      else await page.keyboard.press("Escape");
      await frames(1);
      assert.equal((await state()).mode, "paused");
      assert.equal(await meter.isVisible(), false);
      if (!legacy) assert.equal(await page.locator("#objective").isVisible(), true);
      const paused = (await state()).stamina;
      await frames(360);
      assert.equal((await state()).stamina, paused, "pausing cannot refill stamina");
      await page.click("#resume");
      await frames(20);
      await page.screenshot({ path: `docs/stamina-${legacy ? "legacy" : "campaign"}-${mobile ? "mobile" : "desktop"}.png` });
      await frames(720);
      assert.equal((await state()).stamina, 1);
      assert.equal(await meter.evaluate((el) => el.classList.contains("visible")), false);
      await context.close();
    }
  }
  assert.deepEqual(errors, []);
  console.log("PASS: progressive keyboard/touch sprint, stamina HUD, recovery and pause in campaign and legacy on desktop/mobile.");
} finally {
  await browser.close();
}
