import assert from "node:assert/strict";
import test from "node:test";
import { CanvasResolution, FRAME_STEP, captureScene, followCamera, presentScene, respawnShade, snapCamera } from "../src/presentation.js";
import { createPlayer, stepPlayer } from "../src/physics.js";

test("render frames move before the next physics step without sliding a planted paw", () => {
  const view = { w: 1000, h: 760, camera: { x: 90, y: 0 } };
  const player = { x: 400, y: 520, rig: { feet: [{ wx: 410, wy: 519 }, { wx: 383, wy: 510 }] } };
  const state = { mode: "playing", player };
  const previous = captureScene(view, state);
  player.x = 402;
  player.rig.feet[1].wx = 387;
  player.rig.feet[1].wy = 506;
  view.camera.x = 91;
  const shown = presentScene(view, state, previous, 0.5);
  assert.equal(shown.state.player.x, 401);
  assert.equal(shown.view.camera.x, 90.5);
  assert.deepEqual(shown.state.player.rig.feet, [{ wx: 410, wy: 519 }, { wx: 385, wy: 508 }]);
  assert.equal(player.x, 402);

  player.rig.riding = true;
  assert.equal(presentScene(view, state, previous, 0.5).state.player, player);
  const respawn = { ...state, player: { x: 40, y: 440 } };
  assert.equal(presentScene(view, respawn, previous, 0.5).view, view);
});

test("the camera stays still for small movements and the look-ahead eases on a reversal", () => {
  const view = { w: 1000, camera: { x: 90, y: 0 } };
  followCamera(view, 100, 0, 0, 600, FRAME_STEP);
  assert.equal(view.camera.x, 90);
  for (let i = 0; i < 120; i++) followCamera(view, 100, 300, 0, 600, FRAME_STEP);
  assert.ok(view.camera.x > 90);
  const before = view.lookAhead;
  followCamera(view, 100, -300, 0, 600, FRAME_STEP);
  assert.ok(view.lookAhead < before && view.lookAhead > before - 4);
});

test("render resolution reacts to sustained slow frames and returns after stable frames", () => {
  const canvas = { width: 0, height: 0 };
  const resolution = new CanvasResolution(canvas);
  resolution.resize(844, 390, 3);
  assert.deepEqual(canvas, { width: 1688, height: 780 });
  resolution.sample(0.09);
  for (let i = 0; i < 15; i++) resolution.sample(1 / 60);
  assert.equal(canvas.width, 1688);
  for (let i = 0; i < 38; i++) resolution.sample(1 / 30);
  assert.equal(canvas.width, 1418);
  for (let i = 0; i < 510; i++) resolution.sample(1 / 60);
  assert.equal(canvas.width, 1688);
});

test("the running camera tracks a fast cat and decelerates smoothly when the input ends", () => {
  const player = createPlayer(703, 120);
  const view = { w: 1300, camera: { x: 235, y: 0 } };
  const platforms = [{ id: 1, x: 0, w: 9000, y: 120 }];
  const switches = new Set();
  const advance = (input) => {
    stepPlayer(player, input, FRAME_STEP, platforms, switches);
    followCamera(view, player.x - view.w * 0.36, player.vx, 0, 8000, FRAME_STEP);
  };
  for (let i = 0; i < 200; i++) advance({ right: true, run: true });
  assert.ok(view.cameraVelocity > 300);
  for (let i = 0; i < 22; i++) {
    const previousVelocity = view.cameraVelocity;
    advance({});
    assert.ok(Math.abs(view.cameraVelocity - previousVelocity) < 9);
    assert.ok(player.x - view.camera.x < view.w * 0.48);
  }
  snapCamera(view, 100, -15);
  assert.deepEqual(view.camera, { x: 100, y: -15 });
  assert.equal(view.cameraVelocity, 0);
  assert.equal(view.lookAhead, 0);
  assert.equal(respawnShade(0.7), 1);
  assert.ok(respawnShade(0.35) > 0 && respawnShade(0.35) < 1);
  assert.equal(respawnShade(0), 0);
});

test("repeated late frames during fast scrolling lower the budget even on 1x screens", () => {
  for (const scrolling of [false, true]) {
    const canvas = { width: 0, height: 0 };
    const resolution = new CanvasResolution(canvas);
    resolution.resize(1000, 560, 1);
    for (let i = 0; i < 90; i++) resolution.sample(i % 5 === 0 ? 0.025 : 1 / 60, scrolling);
    assert.equal(canvas.width, scrolling ? 840 : 1000);
  }
});
