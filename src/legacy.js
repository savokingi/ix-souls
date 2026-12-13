import { clamp, damp, random, lerp, smooth } from "./math.js";
import { createLevel, CHAPTERS, biomeAt } from "./level.js";
import { createPlayer, stepPlayer } from "./physics.js?v=0.6.7";
import { updateStaminaMeter } from "./stamina.js";
import { drawCat, updateCatRig } from "./cat.js?v=0.6.8";
import {
  wakePose,
  homePose,
  WAKE_DURATION,
  HOME_DURATION,
} from "./cinematics.js";
import { WorldRenderer } from "./world.js?v=0.7.0";
import { AudioEngine } from "./audio.js?v=0.7.1";
import { FRAME_STEP, CanvasResolution, captureScene, presentScene, followCamera, snapCamera, respawnShade } from "./presentation.js?v=0.6.9";

const $ = (id) => document.getElementById(id);
const canvas = $("scene"),
  ctx = canvas.getContext("2d", { alpha: false });
const resolution = new CanvasResolution(canvas);
let previousScene = null;
const world = new WorldRenderer(),
  audio = new AudioEngine(),
  level = createLevel();
const STORAGE = "ix-souls-beta-v1";
const input = {
  left: false,
  right: false,
  jump: false,
  jumpPressed: false,
  run: false,
  down: false,
  slow: false,
  dropPressed: false,
};
const state = {
  mode: "menu",
  menu: true,
  player: createPlayer(),
  level,
  collected: new Set(),
  switches: new Set(),
  checkpoint: level.checkpoints[0],
  particles: [],
  chapter: -1,
  chapterTimer: 0,
  noticeTimer: 0,
  elapsed: 0,
  respawn: 0,
  maxX: 0,
  cinemaTime: 0,
  cinemaStartX: 0,
  menuCameraX: 0,
  homeDepth: 0,
  catOpacity: 1,
  pendingContinue: false,
  screenFade: 0,
};
const view = { w: 1280, h: 760, camera: { x: 0, y: 0 }, time: 0, zoom: 1.9 };
let last = 0,
  accumulator = 0,
  muted = false,
  saveData = null,
  interactPressed = false,
  currentInteract = null,
  renderedMode = null;
const coarse = matchMedia("(pointer: coarse)").matches;
const touchPointers = new Map();
if (coarse) {
  document.querySelector(".pause-help").innerHTML =
    "Стрелки слева — идти · Удерживай стрелку для разгона<br>↑ — прыжок / подтянуться · ↓ — отпустить край<br>Кнопка с котом — действие";
}
$("sound").classList.add("sound-on");
$("sound").setAttribute("aria-label", "Выключить звук");
$("sound").setAttribute("aria-pressed", "true");

function readSave() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE));
    if (
      data?.version !== 1 ||
      !Number.isInteger(data.cp) ||
      data.cp < 0 ||
      data.cp >= level.checkpoints.length
    )
      return null;
    return {
      cp: data.cp,
      collected: Array.isArray(data.collected)
        ? data.collected.filter((v) => Number.isInteger(v) && v >= 0 && v < level.memories.length)
        : [],
      switches: Array.isArray(data.switches)
        ? data.switches.filter((v) => v === "bell" || v === "tree")
        : [],
    };
  } catch {
    return null;
  }
}
function save() {
  try {
    localStorage.setItem(
      STORAGE,
      JSON.stringify({
        version: 1,
        cp: level.checkpoints.indexOf(state.checkpoint),
        collected: [...state.collected],
        switches: [...state.switches],
      }),
    );
  } catch {
    /* Saving is optional in private browsing. */
  }
}
saveData = readSave();
$("continue").hidden = !saveData;
function resize() {
  const rect = canvas.getBoundingClientRect();
  view.h = 760;
  view.w = Math.max(500, (760 * rect.width) / Math.max(1, rect.height));
  resolution.resize(rect.width, rect.height, window.devicePixelRatio || 1);
  previousScene = null;
  renderedMode = null;
  if (state.menu) {
    state.player.x = 180;
    state.player.y = 552;
    state.menuCameraX = 180 - view.w * 0.67;
    if (state.mode === "menu") view.camera.x = state.menuCameraX;
  }
}
window.addEventListener("resize", resize);
resize();

function clearInput() {
  audio.cancelMeow();
  for (const k of Object.keys(input)) input[k] = false;
  heldKeys?.clear();
  touchPointers.clear();
  state.player.touchRunTime = 0;
  interactPressed = false;
  document
    .querySelectorAll(".touch-controls .active")
    .forEach((b) => b.classList.remove("active"));
}
function notice(text, duration = 4) {
  $("notice").textContent = text;
  $("notice").classList.add("visible");
  state.noticeTimer = duration;
}
function showChapter(index) {
  if (index === state.chapter) return;
  state.chapter = index;
  const ch = CHAPTERS[index];
  $("chapter").textContent = ch.name;
  $("chapter-number").textContent = `ГЛАВА ${ch.number}`;
  $("chapter-title").textContent = ch.name;
  $("chapter-description").textContent = ch.description;
  $("chapter-card").classList.add("show");
  state.chapterTitle = ch.name;
  state.chapterTimer = 4.5;
  state.chapterCameraX = view.camera.x;
}
function updateHUD() {
  const count = `${state.collected.size} / ${level.memories.length}`,
    progress = `${clamp((state.maxX / level.end) * 100, 0, 100).toFixed(1)}%`;
  if ($("memories").textContent !== count) $("memories").textContent = count;
  if ($("route-fill").style.width !== progress)
    $("route-fill").style.width = progress;
}
function begin(continuing = false) {
  if (state.mode === "awakening" || state.mode === "homecoming") return;
  if (state.mode === "menu") {
    clearInput();
    document.activeElement?.blur();
    audio.setMuted(muted);
    audio.unlock();
    state.mode = "awakening";
    state.cinemaTime = 0;
    state.cinemaStartX = 180;
    state.pendingContinue = continuing;
    document.body.classList.add("departing");
    return;
  }
  enterGame(continuing);
}
function enterGame(continuing = false, fromWake = false) {
  clearInput();
  document.activeElement?.blur();
  audio.setMuted(muted);
  audio.unlock();
  state.menu = false;
  state.mode = "playing";
  state.collected = new Set(continuing ? saveData.collected : []);
  state.switches = new Set(continuing ? saveData.switches : []);
  state.checkpoint = level.checkpoints[continuing ? saveData.cp : 0];
  if (!fromWake)
    state.player = createPlayer(state.checkpoint.x, state.checkpoint.y);
  state.chapter = -1;
  state.elapsed = 0;
  state.maxX = state.player.x;
  state.particles = [];
  state.respawn = 0;
  state.catOpacity = 1;
  state.homeDepth = 0;
  view.zoom = 1;
  snapCamera(view, Math.max(0, state.player.x - view.w * 0.36), state.player.y - 552);
  $("intro").hidden = true;
  $("intro-footer").hidden = true;
  $("ending").hidden = true;
  $("pause-panel").hidden = true;
  $("journey").hidden = false;
  $("pause").hidden = false;
  $("route").hidden = false;
  $("touch").hidden = !coarse;
  $("hint").hidden = false;
  document.body.classList.add("playing");
  document.body.classList.remove("departing");
  showChapter(CHAPTERS.findLastIndex((c) => state.player.x >= c.x));
  updateHUD();
  save();
}
function pause() {
  if (state.mode !== "playing") return;
  state.mode = "paused";
  clearInput();
  $("pause-panel").hidden = false;
  $("touch").hidden = true;
  $("hint").hidden = true;
  audio.setMuted(true);
  $("resume").focus();
}
function resume() {
  if (state.mode !== "paused") return;
  state.mode = "playing";
  $("pause-panel").hidden = true;
  $("touch").hidden = !coarse;
  $("hint").hidden = false;
  audio.setMuted(muted);
  clearInput();
  last = performance.now();
}
function menu() {
  state.mode = "menu";
  state.menu = true;
  clearInput();
  $("pause-panel").hidden = true;
  $("ending").hidden = true;
  $("intro").hidden = false;
  $("intro-footer").hidden = false;
  $("journey").hidden = true;
  $("pause").hidden = true;
  $("route").hidden = true;
  $("touch").hidden = true;
  $("hint").hidden = true;
  $("chapter-card").classList.remove("show");
  $("notice").classList.remove("visible");
  document.body.classList.remove("playing");
  view.camera.x = 0;
  view.camera.y = 0;
  state.player = createPlayer(view.w * 0.69, 552);
  state.player.x = 180;
  state.menuCameraX = 180 - view.w * 0.67;
  view.camera.x = state.menuCameraX;
  view.zoom = 1.9;
  state.catOpacity = 1;
  state.homeDepth = 0;
  state.cinemaTime = 0;
  state.screenFade = 0;
  document.body.classList.remove("departing");
  saveData = readSave();
  $("continue").hidden = !saveData;
  audio.setMuted(muted);
  $("start").focus();
}
function respawn() {
  state.player = createPlayer(state.checkpoint.x, state.checkpoint.y);
  snapCamera(view, Math.max(0, state.player.x - view.w * 0.36), state.player.y - 552);
  state.respawn = 0.7;
  clearInput();
  notice("Мягкие лапы. Ещё одна попытка.", 2.5);
}
function burst(x, y, color, count = 14) {
  const r = random(Math.floor(view.time * 1000));
  for (let i = 0; i < count; i++)
    state.particles.push({
      x,
      y,
      vx: (r() - 0.5) * 95,
      vy: -15 - r() * 70,
      life: 0.6 + r() * 0.65,
      max: 1.2,
      size: 0.7 + r() * 1.5,
      color,
    });
}
function finish() {
  state.mode = "ending";
  clearInput();
  audio.finish();
  $("ending").hidden = false;
  $("touch").hidden = true;
  $("hint").hidden = true;
  $("ending-copy").innerHTML =
    `Ты сохранил ${state.collected.size} из ${level.memories.length} тихих воспоминаний.<br>${state.collected.size === level.memories.length ? "Все огоньки нашли дорогу домой." : "Остальные огоньки будут ждать на знакомых тропах."}`;
  try {
    localStorage.removeItem(STORAGE);
  } catch {}
  saveData = null;
  $("again").focus();
}
function interact() {
  const p = state.player;
  p.action = 0.7;
  if (!currentInteract) {
    burst(p.x + p.dir * 30, p.y - 40, "#dbe6f8", 4);
    return;
  }
  const o = currentInteract;
  if (o.id === "home") {
    state.mode = "homecoming";
    state.cinemaTime = 0;
    state.cinemaStartX = p.x;
    clearInput();
    $("touch").hidden = true;
    $("hint").hidden = true;
    $("pause").hidden = true;
    $("chapter-card").classList.remove("show");
    $("notice").classList.remove("visible");
    return;
  }
  if (!state.switches.has(o.id)) {
    state.switches.add(o.id);
    audio.interact();
    notice(o.done, 4);
    burst(o.x, o.y - 65, "#efdc9e", 26);
    save();
  }
}

$("start").addEventListener("click", () => begin());
$("continue").addEventListener("click", () => begin(true));
$("pause").addEventListener("click", pause);
$("resume").addEventListener("click", resume);
$("to-menu").addEventListener("click", menu);
$("again").addEventListener("click", () => begin());
$("restart-checkpoint").addEventListener("click", () => {
  resume();
  respawn();
});
$("sound").addEventListener("click", toggleSound);
function toggleSound() {
  muted = !muted;
  audio.unlock();
  audio.setMuted(muted || state.mode === "paused");
  $("sound").classList.toggle("sound-on", !muted);
  $("sound").setAttribute(
    "aria-label",
    muted ? "Включить звук" : "Выключить звук",
  );
  $("sound").setAttribute("aria-pressed", String(!muted));
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if ($("game").requestFullscreen) {
      await $("game").requestFullscreen();
      if (coarse && screen.orientation?.lock)
        await screen.orientation.lock("landscape").catch(() => {});
    } else notice("Используй полноэкранный режим браузера.", 3);
  } catch {
    notice("Полноэкранный режим доступен через меню браузера.", 3);
  }
}
$("fullscreen").addEventListener("click", fullscreen);
const keymap = {
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  Space: "jump",
  ArrowUp: "jump",
  KeyW: "jump",
  ShiftLeft: "run",
  ShiftRight: "run",
  ArrowDown: "down",
  KeyS: "down",
  ControlLeft: "slow",
  ControlRight: "slow",
};
const heldKeys = new Set();
window.addEventListener("keydown", (e) => {
  if (
    state.mode !== "playing" &&
    e.target instanceof HTMLButtonElement &&
    ["Space", "Enter"].includes(e.code)
  )
    return;
  if (
    ["Space", "ArrowUp", "ArrowLeft", "ArrowRight", "ArrowDown"].includes(
      e.code,
    )
  )
    e.preventDefault();
  if (!e.repeat) {
    if (state.mode === "menu" && e.code === "Space") {
      e.preventDefault();
      begin();
      return;
    }
    if (e.code === "Escape") {
      state.mode === "playing" ? pause() : resume();
      return;
    }
    if (e.code === "KeyM") {
      toggleSound();
      return;
    }
    if (e.code === "KeyF") {
      fullscreen();
      return;
    }
  }
  if (state.mode !== "playing") return;
  if (keymap[e.code]) {
    heldKeys.add(e.code);
    const k = keymap[e.code];
    if (k === "jump" && !input.jump && !e.repeat) input.jumpPressed = true;
    if (k === "down" && !e.repeat) input.dropPressed = true;
    input[k] = true;
  }
  if (e.code === "KeyE" && !e.repeat && audio.startMeow(e.code, e.timeStamp)) interactPressed = true;
});
window.addEventListener("keyup", (e) => {
  heldKeys.delete(e.code);
  if (e.code === "KeyE") void audio.endMeow(e.code, e.timeStamp);
  if (keymap[e.code]) {
    const k = keymap[e.code];
    input[k] = [...heldKeys].some((code) => keymap[code] === k) || [...touchPointers.values()].includes(k);
  }
});
for (const button of document.querySelectorAll("[data-control]")) {
  const control = button.dataset.control;
  button.addEventListener("pointerdown", (e) => {
    if (state.mode !== "playing") return;
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    touchPointers.set(e.pointerId, control);
    button.classList.add("active");
    if (control === "interact") {
      if (audio.startMeow(e.pointerId, e.timeStamp)) interactPressed = true;
    } else {
      input[control] = true;
      if (control === "jump") input.jumpPressed = true;
      if (control === "down") input.dropPressed = true;
    }
    audio.unlock();
  });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
    button.addEventListener(name, (e) => {
      e.preventDefault();
      touchPointers.delete(e.pointerId);
      if (control === "interact") void audio.endMeow(e.pointerId, e.timeStamp, name !== "pointerup");
      const touched = [...touchPointers.values()].includes(control);
      if (!touched) button.classList.remove("active");
      if (!touched && (control === "left" || control === "right")) state.player.touchRunTime = 0;
      if (control !== "interact")
        input[control] = touched || [...heldKeys].some((code) => keymap[code] === control);
    });
}
window.addEventListener("blur", () => {
  heldKeys.clear();
  clearInput();
  pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
document.addEventListener("contextmenu", (e) => {
  if (e.target.closest("#touch")) e.preventDefault();
});

function update(dt) {
  if (state.mode === "menu") {
    state.player.idle += dt;
    updateCatRig(state.player, dt,{sleep:1,platforms:level.platforms,switches:state.switches});
    return;
  }
  if (state.mode === "awakening") {
    state.cinemaTime += dt;
    const pose = wakePose(state.cinemaTime),
      p = state.player,
      old = p.x;
    p.x = 180 + pose.walk;
    p.vx = (p.x - old) / dt;
    p.sit = 0;
    updateCatRig(p, dt,{sleep:pose.sleep,stretch:pose.stretch,platforms:level.platforms,switches:state.switches});
    view.camera.x = lerp(state.menuCameraX, 0, pose.camera);
    view.zoom = pose.zoom;
    if (state.pendingContinue)
      state.screenFade = smooth(3.1, WAKE_DURATION, state.cinemaTime);
    if (state.cinemaTime >= WAKE_DURATION)
      enterGame(state.pendingContinue, !state.pendingContinue);
    return;
  }
  if (state.mode === "homecoming") {
    state.cinemaTime += dt;
    const home = level.interactions.find((o) => o.id === "home"),
      pose = homePose(state.cinemaTime, state.cinemaStartX, home),
      p = state.player;
    const oldX = p.x,
      oldY = p.y;
    p.x = pose.x;
    p.y = pose.y;
    p.vx = (p.x - oldX) / dt;
    p.vy = (p.y - oldY) / dt;
    p.dir = pose.dir;
    p.motion = pose.motion;
    p.grounded = pose.motion === "ground";
    p.sit = pose.anticipation;
    state.homeDepth = pose.depth;
    state.catOpacity = pose.opacity;
    updateCatRig(p, dt,{platforms:level.platforms,switches:state.switches});
    if (state.cinemaTime >= 1.4 && state.cinemaTime - dt < 1.4) audio.jump();
    if (state.cinemaTime >= 2.2 && state.cinemaTime - dt < 2.2)
      audio.land(0.22);
    view.camera.x = damp(view.camera.x, home.x - view.w * 0.64, 2, dt);
    view.camera.y = damp(view.camera.y, -25, 2, dt);
    view.zoom = damp(view.zoom, 1.18, 1.3, dt);
    if (pose.done) finish();
    return;
  }
  if (state.mode !== "playing") return;
  state.screenFade = Math.max(0, state.screenFade - dt * 2.7);
  state.elapsed += dt;
  state.respawn = Math.max(0, state.respawn - dt);
  const p = state.player;
  if (state.respawn <= 0.34) {
    const autoRun = touchPointers.size > 0
      && [...touchPointers.values()].some((control) => control === "left" || control === "right");
    const result = stepPlayer(
      p,
      autoRun || input.dropPressed ? { ...input, autoRun, down: input.down || input.dropPressed } : input,
      dt,
      level.platforms,
      state.switches,
    );
    input.dropPressed = false;
    updateCatRig(p, dt,{input,events:result,platforms:level.platforms,switches:state.switches,
      attention:world.attention(state),reducedMotion:world.reduced});
    input.jumpPressed = false;
    if (result.jumped) audio.jump();
    if (result.grabbed) audio.land(0.15);
    if (result.climbed) audio.land(0.12);
    if (result.landed) {
      audio.land(result.landed / 1000);
      if (result.landed > 340)
        burst(p.x, p.y - 2, biomeAt(p.x) > 0.5 ? "#607aaf" : "#747e9a", 7);
    }
  }
  state.maxX = Math.max(state.maxX, p.x);
  p.x = Math.min(p.x, level.end);
  if (p.y > 1040) {
    respawn();
    return;
  }
  for (const cp of level.checkpoints) {
    if (cp.x > state.checkpoint.x && p.x > cp.x - 20 && p.grounded) {
      state.checkpoint = cp;
      audio.checkpoint();
      notice("Фонарь запомнил твой путь.", 3);
      save();
    }
  }
  for (const m of level.memories) {
    if (
      !state.collected.has(m.id) &&
      Math.hypot(p.x - m.x, p.y - 30 - m.y) < 44
    ) {
      state.collected.add(m.id);
      audio.collect();
      burst(m.x, m.y, "#efe0ae", 17);
      notice(m.text, 4);
      save();
    }
  }
  currentInteract =
    level.interactions.find(
      (o) =>
        Math.abs(p.x - o.x) < 86 &&
        Math.abs(p.y - o.y) < 52 &&
        !state.switches.has(o.id) &&
        (o.id !== "home" || p.grounded),
    ) || null;
  if (interactPressed) {
    interact();
    interactPressed = false;
  }
  const ch = CHAPTERS.findLastIndex((c) => p.x >= c.x);
  if (ch !== state.chapter) showChapter(ch);
  if (state.chapterTimer > 0) {
    state.chapterTimer -= dt;
    if (state.chapterTimer <= 0) $("chapter-card").classList.remove("show");
  }
  if (state.noticeTimer > 0) {
    state.noticeTimer -= dt;
    if (state.noticeTimer <= 0) $("notice").classList.remove("visible");
  }
  let hint = "";
  if (p.motion === "hang")
    hint = coarse
      ? "Прыжок — подтянуться. Стрелка вниз — отпустить."
      : '<kbd>Пробел</kbd> подтянуться <span style="margin-left:16px"><kbd>S</kbd> отпустить</span>';
  else if (p.motion === "climb") hint = "";
  else if (currentInteract)
    hint = `<kbd>E</kbd>${currentInteract.label}${coarse ? " — кнопка с котом" : ""}`;
  else if (p.x < 440 && state.elapsed < 16)
    hint = coarse
      ? "Левая рука — идти. Правая — прыгать."
      : '<kbd>A</kbd><kbd>D</kbd> идти <span style="margin-left:20px"><kbd>Пробел</kbd> прыгать</span>';
  else if (p.x > 540 && p.x < 870)
    hint = coarse
      ? "Удерживай прыжок, чтобы прыгнуть дальше."
      : "<kbd>Пробел</kbd> Удерживай, чтобы прыгнуть дальше";
  else if (p.x > 2790 && p.x < 3220 && !state.switches.has("bell"))
    hint = "У старого моста есть голос. Прислушайся к колокольчику.";
  else if (p.x > 6530 && p.x < 7090 && !state.switches.has("tree"))
    hint = "Позови лес у погасшего фонаря.";
  else if (p.idle > 9 && p.grounded)
    hint = coarse
      ? "Можно не спешить. Или тихонько мяукнуть."
      : "<kbd>E</kbd> Можно просто тихонько мяукнуть";
  if ($("hint").innerHTML !== hint) $("hint").innerHTML = hint;
  document.querySelector('[data-control="down"]').hidden = p.motion !== "hang";
  for (const part of state.particles) {
    part.life -= dt;
    part.x += part.vx * dt;
    part.y += part.vy * dt;
    part.vy += 35 * dt;
  }
  state.particles = state.particles.filter((v) => v.life > 0);
  followCamera(view, p.x - view.w * 0.36, p.vx, 0, Math.max(0, level.end - view.w + 90), dt);
  view.camera.y = damp(view.camera.y, clamp(p.y - 540, -145, 95), 2.1, dt);
  audio.update(dt, {
    footfalls:p.rig?.touchdowns||[],
    biome: biomeAt(p.x) > 0.5 ? "forest" : "roofs",
    speed: p.vx,
    grounded: p.grounded,
  });
  updateHUD();
}
function render(view, state) {
  updateStaminaMeter(state.player, state.mode);
  ctx.setTransform(canvas.width / view.w, 0, 0, canvas.height / view.h, 0, 0);
  ctx.save();
  if (view.zoom !== 1) {
    const anchorX = view.w * 0.67,
      anchorY = 552;
    ctx.translate(anchorX, anchorY);
    ctx.scale(view.zoom, view.zoom);
    ctx.translate(-anchorX, -anchorY);
  }
  world.draw(ctx, view, state);
  world.foreground(ctx, view, state);
  ctx.save();
  ctx.translate(-view.camera.x, -view.camera.y);
  const waking = state.mode === "awakening" ? wakePose(state.cinemaTime) : null;
  if (state.homeDepth > 0) {
    const home = level.interactions.find((o) => o.id === "home"),
      left = view.camera.x - 500;
    ctx.beginPath();
    const fromRight = state.cinemaStartX > home.x;
    ctx.rect(
      fromRight ? home.x - 24 : left,
      view.camera.y - 500,
      fromRight
        ? view.camera.x + view.w + 500 - (home.x - 24)
        : home.x + 24 - left,
      view.h + 1000,
    );
    ctx.clip();
    ctx.translate(state.player.x, state.player.y);
    ctx.scale(1 - state.homeDepth * 0.72, 1 - state.homeDepth * 0.08);
    ctx.translate(-state.player.x, -state.player.y);
  }
  drawCat(ctx, state.player, view.time, {
    sleep: state.mode === "menu" ? 1 : waking?.sleep || 0,
    stretch: waking?.stretch || 0,
    opacity: state.catOpacity,
    light: world.p.light,
  });
  ctx.restore();
  if (state.mode === "homecoming" || state.mode === "ending")
    world.homeForeground(ctx, view, state);
  ctx.restore();
  if (state.respawn > 0) {
    ctx.fillStyle = `rgba(3,8,24,${respawnShade(state.respawn)})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }
  if (state.screenFade > 0) {
    ctx.fillStyle = `rgba(3,8,24,${state.screenFade})`;
    ctx.fillRect(0, 0, view.w, view.h);
  }
}
function frame(now) {
  const interval = (now - (last || now)) / 1000;
  const dt = clamp(interval, 0, 0.05);
  last = now;
  if (state.mode !== "paused") {
    view.time += dt;
    accumulator += dt;
    while (accumulator >= FRAME_STEP) {
      if (accumulator < 2 * FRAME_STEP) previousScene = captureScene(view, state);
      update(FRAME_STEP);
      accumulator -= FRAME_STEP;
    }
  } else previousScene = null;
  if (state.mode !== "paused" || renderedMode !== state.mode) {
    if (state.mode === "playing") resolution.sample(interval, Math.abs(view.cameraVelocity) > 195);
    const shown = presentScene(view, state, previousScene, accumulator / FRAME_STEP);
    render(shown.view, shown.state);
    renderedMode = state.mode;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if (
  "serviceWorker" in navigator &&
  location.hostname !== "localhost" &&
  location.hostname !== "127.0.0.1"
)
  navigator.serviceWorker.register("./sw.js").catch(() => {});

// Read-only inspection supports a reproducible browser QA pass without gameplay cheats.
window.ixSouls = {
  get state() {
    return {
      mode: state.mode,
      x: state.player.x,
      y: state.player.y,
      vx: state.player.vx,
      vy: state.player.vy,
      accel: state.player.accel,
      stamina: state.player.stamina,
      fatigue: state.player.fatigue,
      exhausted: state.player.exhausted,
      grounded: state.player.grounded,
      platform: state.player.platform,
      chapter: state.chapter,
      memories: state.collected.size,
      switches: [...state.switches],
      checkpoint: state.checkpoint.x,
      camera: { ...view.camera },
      width: view.w,
      height: view.h,
      touch: coarse,
      particles: state.particles.length,
      motion: state.player.motion,
      ledge: state.player.ledge ? { ...state.player.ledge } : null,
      climbT: state.player.climbT,
      cinemaTime: state.cinemaTime,
      zoom: view.zoom,
    };
  },
};
