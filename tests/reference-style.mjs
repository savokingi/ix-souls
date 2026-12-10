import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  for (const [name, cp] of [
    ["blue", 2],
    ["orange", 1],
  ]) {
    await p.goto("http://localhost:4173/?legacy");
  await p.waitForFunction(() => window.ixSouls);
    await p.evaluate(
      (cp) =>
        localStorage.setItem(
          "ix-souls-beta-v1",
          JSON.stringify({
            version: 1,
            cp,
            collected: [],
            switches: ["bell", "tree"],
          }),
        ),
      cp,
    );
    await p.reload();
  await p.waitForFunction(() => window.ixSouls);
    await p.click("#continue");
    await p.waitForFunction(() => window.ixSouls.state.mode === "playing");
    const goal = name === "blue" ? 6140 : 3550;
    let jumped = false;
    await p.keyboard.down("d");
    while ((await p.evaluate(() => window.ixSouls.state.x)) < goal) {
      const state = await p.evaluate(() => window.ixSouls.state);
      if (name === "blue" && state.x > 5810 && !jumped) {
        jumped = true;
        await p.keyboard.down("Space");
      }
      if (name === "blue" && state.x > 6030) await p.keyboard.up("Space");
      await p.waitForTimeout(30);
    }
    await p.keyboard.up("d");
    await p.keyboard.down("a");
    await p.waitForTimeout(100);
    await p.keyboard.up("a");
    await p.waitForTimeout(6500);
    await p.screenshot({ path: `docs/reference-${name}-final.png` });
  }
  // The emissive core must have no coloured coat, eyes, nose, or internal shading.
  const result = await p.evaluate(async () => {
    const { drawCat, updateCatRig } = await import("./src/cat.js");
    const { createPlayer } = await import("./src/physics.js");
    const canvas = document.createElement("canvas");
    canvas.width = 400;
    canvas.height = 300;
    const c = canvas.getContext("2d", { willReadFrequently: true });
    const cat = createPlayer(210, 160);
    updateCatRig(cat, 1 / 120);
    drawCat(c, cat, 0);
    const pixels = c.getImageData(0, 0, 400, 300).data;
    let opaque = 0,
      bad = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i + 3] > 250) {
        opaque++;
        if (pixels[i] < 250 || pixels[i + 1] < 250 || pixels[i + 2] < 250)
          bad++;
      }
    return { opaque, bad };
  });
  assert.ok(result.opaque > 1000);
  assert.equal(result.bad, 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: blue forest, orange arcades, seated glowing silhouette; all opaque cat pixels are white.",
  );
} finally {
  await browser.close();
}
