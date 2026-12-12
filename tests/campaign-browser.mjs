import assert from "node:assert/strict";
import { chromium } from "playwright";
import { CAMPAIGN_STORAGE, emptyProgress } from "../src/campaign-save.js";
import { STAGES, createStage } from "../src/campaign.js";
import { planCampaignRoute } from "./campaign-route-plan.js";

const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1000, height: 660 } });
const fullCampaign = process.env.IX_CAMPAIGN_ALL === "1";
const fixture = process.env.IX_CAMPAIGN_FIXTURE_STAGE;
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});
page.setDefaultTimeout(5000);

// Deliver one real animation callback per physics tick. Playback uses trusted
// Playwright keyboard events and reads the public state without editing it.
await page.addInitScript(() => {
  const callbacks = new Map();
  let nextId = 0;
  let time = performance.now() + 1;
  window.requestAnimationFrame = (callback) => {
    callbacks.set(++nextId, callback);
    return nextId;
  };
  window.cancelAnimationFrame = (id) => callbacks.delete(id);
  window.advanceTestFrames = (count, untilMode) => {
    for (let frame = 0; frame < count; frame++) {
      if (untilMode && window.ixSouls?.state.mode === untilMode) break;
      // The epsilon avoids floating point undershoot in the fixed-rate accumulator.
      time += 1000 / 120 + 0.00001;
      const next = [...callbacks];
      callbacks.clear();
      for (const [, callback] of next) callback(time);
    }
  };
});

const state = () => page.evaluate(() => window.ixSouls.state);
const saved = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), CAMPAIGN_STORAGE);
const frames = (count, untilMode) => page.evaluate(
  ([count, untilMode]) => window.advanceTestFrames(count, untilMode), [count, untilMode]);
const focused = () => page.evaluate(() => document.activeElement.id);
const activate = async (id) => {
  const button = page.locator(`#${id}`);
  assert.ok(await button.isVisible(), `#${id} is visible`);
  await button.focus();
  await page.keyboard.press("Enter");
};

const keys = {
  left: "a", right: "d", run: "Shift", jump: "Space", slow: "c", down: "s", interact: "e",
};

function compressedRoute(index) {
  const groups = [];
  for (const input of planCampaignRoute(index)) {
    const held = Object.keys(keys).filter((control) => input[control]).map((control) => keys[control]);
    const pressed = [];
    if (input.jumpPressed) pressed.push("Space");
    if (input.action) pressed.push("e");
    const last = groups.at(-1);
    if (!pressed.length && last && held.join() === last.held.join()) {
      last.count++;
    } else {
      groups.push({ held, pressed, count: 1 });
    }
  }
  return groups;
}

async function play(index) {
  const finalStage = index === STAGES.length - 1;
  const finishedMode = finalStage ? "homecoming" : "complete";
  const held = new Set();
  for (const group of compressedRoute(index)) {
    for (const key of held) {
      if (group.held.includes(key) && !group.pressed.includes(key)) continue;
      await page.keyboard.up(key);
      held.delete(key);
    }
    for (const key of group.held) {
      if (held.has(key)) continue;
      await page.keyboard.down(key);
      held.add(key);
    }
    for (const key of group.pressed) {
      if (!held.has(key)) await page.keyboard.press(key);
    }
    await frames(group.count, finishedMode);
  }
  for (const key of held) await page.keyboard.up(key);
  const result = await state();
  assert.equal(result.mode, finishedMode, JSON.stringify(result));
  assert.equal(result.stage, index);
  assert.equal(result.adventure.stats.resets, 0, "route completed without respawn");
  if (finalStage) {
    await frames(220);
    assert.equal((await state()).mode,"homecoming");
    const jumpState=await state(),home=createStage(index).exit;
    assert.ok(jumpState.y < home.y-20, 'hero jumps up to the window');
    assert.ok(jumpState.adventure.entities.find(entity=>entity.type==='kitten').y < home.y, 'kitten follows up to the window');
    if(fixture)await page.screenshot({path:'docs/campaign-home-jump.png'});
    await frames(130);
    if(fixture)await page.screenshot({path:'docs/campaign-home-entry.png'});
    await frames(750, "ending");
    assert.equal((await state()).mode, "ending");
    assert.ok((await page.locator("#ending-copy").textContent()).includes(`${STAGES.length} из ${STAGES.length}`));
    await page.waitForTimeout(800);
    if (fullCampaign && !fixture) await page.screenshot({ path: "docs/campaign-ending.png" });
    return result;
  }
  assert.ok(await page.locator("#level-complete").isVisible());
  assert.equal(await page.locator("#completed-name").textContent(), STAGES[index].title);
  assert.equal(await page.locator("#next-stage-title").textContent(), STAGES[index + 1].title);
  assert.ok((await page.locator("#completed-copy").textContent()).startsWith(`${result.memories} из 3`));
  assert.equal(await focused(), "next-stage");
  return result;
}

const node = (index) => page.locator(`.stage-node[data-stage="${index}"]`);

async function openMenu() {
  await page.waitForFunction(() => window.ixSouls?.state.mode === "menu", null, { polling: 25 });
}

async function runFixture() {
  const index = Number(fixture) - 1;
  assert.ok(Number.isInteger(index) && STAGES[index], `IX_CAMPAIGN_FIXTURE_STAGE must be 1–${STAGES.length}`);
  const progress = { ...emptyProgress(), current: index, unlocked: index };
  for (let previous = 0; previous < index; previous++) {
    progress.levels[previous] = { completed: true, memories: [], checkpoint: 0 };
  }
  await page.evaluate(({ key, progress }) => localStorage.setItem(key, JSON.stringify(progress)),
    { key: CAMPAIGN_STORAGE, progress });
  await page.reload();
  await openMenu();
  await activate("menu-map");
  await node(index).focus();
  await page.keyboard.press("Enter");
  await frames(180, "playing");
  assert.equal((await state()).stage, index);
  await play(index);
  console.log(`Stage ${index + 1} keyboard QA passed after starting from an unlock fixture.`);
}

async function startCampaign() {
  await activate("menu-map");
  assert.equal((await state()).mode, "map");
  assert.equal(await page.locator(".stage-node").count(), STAGES.length);
  assert.ok(await node(0).isEnabled());
  assert.ok(await node(1).isDisabled());
  assert.ok(await node(STAGES.length - 1).isDisabled());
  assert.equal(await focused(), "close-map");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.stage), "0");
  await page.keyboard.press("Tab");
  assert.equal(await focused(), "close-map");
  await page.keyboard.press("Escape");
  assert.equal(await focused(), "menu-map");

  await activate("start");
  await frames(750, "playing");
  assert.equal((await state()).mode, "playing");
  const first = await play(0);
  assert.equal(first.unlocked, 1);
  assert.ok(first.memories > 0, "first level earns a memory through play");
  assert.ok((await saved()).levels[0].completed);
  await page.keyboard.press("Enter");
  await frames(180, "playing");
  assert.equal((await state()).stage, 1);
  assert.equal((await state()).mode, "playing");

  const second = await play(1);
  assert.equal(second.unlocked, 2);
  assert.ok(second.switches.includes("lift-span"));
  assert.equal(second.adventure.stats.puzzles, 1);
  const progress = await saved();
  assert.equal(progress.unlocked, 2);
  assert.ok(progress.levels[1].completed);
  assert.ok(progress.levels[1].bestTime > 0);

  return progress;
}

async function finishCampaign() {
  for (let index = 2; index < STAGES.length; index++) {
    await activate("next-stage");
    await frames(180, "playing");
    assert.equal((await state()).stage, index);
    await play(index);
    console.log(`Integrated keyboard route ${index + 1}/${STAGES.length} passed`);
  }
  const completed = Object.values((await saved()).levels).filter((level) => level.completed);
  assert.equal(completed.length, STAGES.length);
  console.log(`Full campaign browser QA: all ${STAGES.length} stages earned and completed with keyboard commands, including final homecoming.`);
}

async function verifySavedProgress(progress) {
  await page.reload();
  await openMenu();
  assert.equal((await state()).unlocked, 2);
  assert.ok(await page.locator("#continue").isVisible());
  assert.deepEqual(await saved(), progress);
  await activate("menu-map");
  assert.match(await node(0).getAttribute("class"), /completed/);
  assert.match(await node(1).getAttribute("class"), /completed/);
  assert.ok(await node(2).isEnabled());
  assert.ok(await node(3).isDisabled());
  await page.keyboard.press("Shift+Tab");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.stage), "2");
  await page.keyboard.press("Tab");
  assert.equal(await focused(), "close-map");

  await node(0).focus();
  await page.keyboard.press("Enter");
  await frames(180, "playing");
  assert.equal((await state()).stage, 0);
  assert.equal((await state()).memories, 0, "the current replay starts with an empty collection");
  const replay = await saved();
  for (const index of [0, 1]) {
    assert.equal(replay.levels[index].completed, true);
    assert.deepEqual(replay.levels[index].memories, progress.levels[index].memories);
    assert.equal(replay.levels[index].bestTime, progress.levels[index].bestTime);
  }

  console.log("Campaign keyboard QA passed: two levels, crate puzzle, result flow, save reload, replay progress, and map focus.");
}

try {
  await page.goto(process.env.IX_SOULS_URL || "http://localhost:4173/");
  await openMenu();
  if (fixture) {
    await runFixture();
  } else {
    const progress = await startCampaign();
    if (fullCampaign) await finishCampaign();
    else await verifySavedProgress(progress);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
