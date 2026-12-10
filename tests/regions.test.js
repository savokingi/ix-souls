import test from "node:test";
import assert from "node:assert/strict";
import { CHAPTERS, REGIONS, createLevel, regionAt, regionWeights, scenerySpans } from "../src/level.js";

test("location slices cover the viewport once, without gaps or overlaps", () => {
  for (const width of [500, 1280, 2200, 4000]) {
    for (let x = -900; x < createLevel().end; x += 53) {
      const spans = scenerySpans(x, width);
      assert.equal(spans[0].left, 0);
      assert.equal(spans.at(-1).right, width);
      for (let i = 0; i < spans.length; i++) {
        const span = spans[i];
        assert.ok(span.right > span.left);
        assert.equal(regionAt(x + (span.left + span.right) / 2), span.key);
        if (i) assert.equal(span.left, spans[i - 1].right);
      }
    }
  }
});

test("color transitions remain normalized and scenery changes exactly at each chapter", () => {
  for (let x = -900; x < 28000; x += 17) {
    const weights = regionWeights(x);
    assert.ok(Object.values(weights).every((v) => v >= 0 && v <= 1));
    assert.ok(Math.abs(Object.values(weights).reduce((a, b) => a + b, 0) - 1) < 1e-12);
  }
  CHAPTERS.forEach((chapter, i) => {
    assert.equal(regionAt(chapter.x), REGIONS[i]);
    if (i) assert.equal(regionAt(chapter.x - 1), REGIONS[i - 1]);
  });
});

test("every location has a usable checkpoint and each memory has support", () => {
  const level = createLevel();
  assert.equal(new Set(level.platforms.map((s) => s.id)).size, level.platforms.length);
  assert.equal(new Set(level.checkpoints.map((s) => regionAt(s.x))).size, CHAPTERS.length);
  for (const item of [...level.checkpoints, ...level.interactions]) {
    assert.ok(level.platforms.some((s) => item.x >= s.x && item.x <= s.x + s.w && item.y === s.y));
  }
  for (const memory of level.memories) {
    assert.ok(level.platforms.some((s) => memory.x >= s.x && memory.x <= s.x + s.w && s.y - memory.y >= 30 && s.y - memory.y < 75));
  }
});
