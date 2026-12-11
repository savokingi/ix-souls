import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
    }),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://localhost:4173/?legacy");
  await page.waitForFunction(() => window.ixSouls);
  await page.click("#start");
  assert.equal(
    (await page.evaluate(() => window.ixSouls.state)).mode,
    "awakening",
  );
  await page.keyboard.press("d");
  await page.waitForTimeout(100);
  assert.equal(
    (await page.evaluate(() => window.ixSouls.state)).x,
    180,
    "Controls cannot interrupt waking",
  );
  await page.waitForFunction(() => window.ixSouls.state.mode === "playing");
  await page.keyboard.down("d");
  await page.waitForFunction(() => window.ixSouls.state.x > 740, null, {
    polling: "raf",
  });
  await page.keyboard.down("Space");
  await page.waitForTimeout(70);
  await page.keyboard.up("Space");
  await page.waitForFunction(
    () => window.ixSouls.state.motion === "hang",
    null,
    { timeout: 2500, polling: "raf" },
  );
  await page.keyboard.up("d");
  await page.waitForTimeout(240);
  let s = await page.evaluate(() => window.ixSouls.state);
  assert.equal(s.y, 562);
  assert.equal(s.ledge.x, 845);
  await page.screenshot({ path: "docs/v2-hang.png" });
  await page.keyboard.press("Space");
  await page.waitForTimeout(230);
  await page.screenshot({ path: "docs/v2-climb.png" });
  await page.waitForFunction(() => window.ixSouls.state.motion === "ground");
  s = await page.evaluate(() => window.ixSouls.state);
  assert.equal(s.platform, 1);
  assert.equal(s.y, 510);
  // The same short jump can be released instead of climbed.
  await page.reload();
  await page.waitForFunction(() => window.ixSouls);
  await page.click("#start");
  await page.waitForFunction(() => window.ixSouls.state.mode === "playing");
  await page.keyboard.down("d");
  await page.waitForFunction(() => window.ixSouls.state.x > 740, null, {
    polling: "raf",
  });
  await page.keyboard.down("Space");
  await page.waitForTimeout(70);
  await page.keyboard.up("Space");
  await page.waitForFunction(
    () => window.ixSouls.state.motion === "hang",
    null,
    { polling: "raf" },
  );
  await page.keyboard.up("d");
  await page.keyboard.press("s");
  await page.waitForTimeout(100);
  assert.equal((await page.evaluate(() => window.ixSouls.state)).motion, "air");
  const mobile = await browser.newContext({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  });
  const p = await mobile.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://localhost:4173/?legacy");
  await p.waitForFunction(() => window.ixSouls);
  await p.click("#start");
  await p.waitForFunction(() => window.ixSouls.state.mode === "playing");
  await p.locator('[data-control="run"]').tap();
  assert.equal(
    await p.locator('[data-control="run"]').getAttribute("aria-pressed"),
    "true",
  );
  const client = await mobile.newCDPSession(p),
    right = await p.locator('[data-control="right"]').boundingBox();
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: right.x + right.width / 2, y: right.y + right.height / 2, id: 1 },
    ],
  });
  await p.waitForTimeout(200);
  const earlySpeed = (await p.evaluate(() => window.ixSouls.state)).vx;
  assert.ok(earlySpeed > 0 && earlySpeed < 190, "Sprint builds speed gradually");
  await p.waitForTimeout(650);
  assert.ok(
    (await p.evaluate(() => window.ixSouls.state)).vx > 300,
    "Sprint toggle works with one held direction finger",
  );
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await p.locator('[data-control="run"]').tap();
  assert.equal(
    await p.locator('[data-control="run"]').getAttribute("aria-pressed"),
    "false",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: wake input lock, real short-jump grab, hanging, animated climb, release, one-finger mobile sprint toggle.",
  );
} finally {
  await browser.close();
}
