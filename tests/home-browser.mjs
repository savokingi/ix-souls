import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createLevel } from "../src/level.js";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const home = createLevel().interactions.find((o) => o.id === "home");
try {
  for (const side of ["left", "right"]) {
    const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      }),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("http://localhost:4173/?legacy");
  await page.waitForFunction(() => window.ixSouls);
    await page.evaluate(() =>
      localStorage.setItem(
        "ix-souls-beta-v1",
        JSON.stringify({
          version: 1,
          cp: 3,
          collected: [0, 1, 2, 3, 4, 5, 6, 7, 8],
          switches: ["bell", "tree"],
        }),
      ),
    );
    await page.reload();
  await page.waitForFunction(() => window.ixSouls);
    await page.click("#continue");
    await page.waitForFunction(() => window.ixSouls.state.mode === "playing");
    const route = createLevel().platforms.filter((s) => !s.optional),
      goal = home.x + (side === "left" ? -50 : 60);
    let jumpUntil = 0;
    await page.keyboard.down("d");
    const deadline = Date.now() + 35000;
    while (Date.now() < deadline) {
      const s = await page.evaluate(() => window.ixSouls.state);
      if (s.x > goal) {
        await page.keyboard.up("d");
        break;
      }
      if (jumpUntil && Date.now() > jumpUntil) {
        await page.keyboard.up("Space");
        jumpUntil = 0;
      }
      const platform = route.find((p) => p.id === s.platform),
        next = route[route.indexOf(platform) + 1];
      if (
        s.grounded &&
        platform &&
        next &&
        !jumpUntil &&
        s.x > platform.x + platform.w - 43
      ) {
        await page.keyboard.down("Space");
        jumpUntil = Date.now() + 860;
      }
      await page.waitForTimeout(35);
    }
    await page.keyboard.press("e");
    await page.waitForFunction(
      () => window.ixSouls.state.mode === "homecoming",
    );
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `docs/v2-home-${side}-jump.png` });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `docs/v2-home-${side}-entry.png` });
    await page.waitForFunction(() => window.ixSouls.state.mode === "ending");
    assert.deepEqual(errors, []);
    const end = await page.evaluate(() => window.ixSouls.state);
    assert.equal(end.x, home.x + (side === "left" ? 31 : -31));
    assert.equal(end.y, 496);
    console.log(
      `PASS home approach from ${side}, animated entry and completion.`,
    );
    await page.close();
  }
} finally {
  await browser.close();
}
