import assert from "node:assert/strict";
import { test } from "node:test";
import { AudioEngine } from "../src/audio.js";

test("the held action chooses one of five meow voices when released", async () => {
  const audio = new AudioEngine();
  audio.context = { state: "running" };
  const voices = [];
  audio.tone = (pitch, duration, volume, options) => {
    if (options.formant) voices.push({ pitch, duration });
  };
  audio.noise = () => {};

  for (const [heldMs, voice] of [
    [0, 0], [139, 0], [140, 1], [329, 1], [330, 2],
    [599, 2], [600, 3], [949, 3], [950, 4], [5000, 4],
  ]) {
    const start = 10_000;
    const previousCount = voices.length;
    assert.ok(audio.startMeow("KeyE", start));
    assert.equal(audio.startMeow("KeyE", start + 10), false);
    assert.equal(voices.length, previousCount);
    await audio.endMeow("KeyE", start + heldMs);
    assert.equal(voices.length, previousCount + 1);
    assert.equal(voices.at(-1).duration, [0.18, 0.30, 0.46, 0.64, 0.91][voice]);
  }
  assert.equal(new Set(voices.map(({ pitch }) => pitch)).size, 5);
});

test("overlapping inputs share a hold and cancellation or muting leaves it silent", async () => {
  const audio = new AudioEngine();
  const holds = [];
  audio.unlock = async () => true;
  audio.meow = (heldMs) => holds.push(heldMs);

  assert.ok(audio.startMeow("KeyE", 10));
  assert.equal(audio.startMeow(1, 100), false);
  await audio.endMeow("KeyE", 390);
  assert.deepEqual(holds, []);
  await audio.endMeow(1, 410);
  await audio.endMeow(1, 411, true);
  assert.deepEqual(holds, [400]);

  audio.startMeow(2, 510);
  await audio.endMeow(2, 605, true);
  audio.startMeow("KeyE", 635);
  audio.cancelMeow();
  await audio.endMeow("KeyE", 912);
  audio.startMeow("KeyE", 920);
  audio.setMuted(true);
  await audio.endMeow("KeyE", 1212);
  assert.deepEqual(holds, [400]);
});
