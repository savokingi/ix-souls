import { clamp, damp, lerp } from "./math.js";

const ranges = {
  crate: 75, rope: 75, kitten: 125, bell: 74, lantern: 74, mouse: 54,
  valve: 72, chime: 72,
};
const valveTurnTime = 0.75;
const chimeRingTime = 0.45;
const prompts = {
  crate: "Удерживай E и нажми влево или вправо, чтобы двигать ящик",
  rope: "Удерживай E и тяни верёвку от стойки",
  kitten: "Нажми E, чтобы позвать котёнка",
  bell: "Нажми E, чтобы позвонить",
  lantern: "Нажми E, чтобы зажечь фонарь",
  mouse: "Нажми E, чтобы царапнуть мышку",
  valve: "Удерживай E, чтобы открыть водосброс",
};
const notices = {
  rope: "Натянутый трос опустил переход.",
  plate: "Тяжесть ящика удерживает переход.",
  kitten: "Котёнок идёт за тобой.",
  bell: "Звон отвлёк ворон.",
  lantern: "Фонарь загорелся.",
  guardian: "Хранитель открыл лунную тропу.",
  mouse: "Мышка юркнула в норку.",
  valve: "Водосброс открыт. Вода уходит.",
  melody: "Мелодия прозвучала. Проход открыт.",
};
const initialStats = { meows: 0, resets: 0, distractions: 0, puzzles: 0 };
const distance = (entity, player) => Math.abs(entity.x - player.x);
const within = (zone, x, padding = 0) =>
  x >= zone.x - padding && x <= zone.x + zone.w + padding;
const sameLevel = (entity, player, padding = 62) =>
  Math.abs(entity.y - player.y) < padding;
const control = (entity) => entity.controls ?? entity.switch ?? entity.id;
const elapsedIn = (time, period, offset = 0) =>
  (((time + offset) % period) + period) % period / period;
const atCheckpoint = (point, player) =>
  distance(point, player) < 33 && sameLevel(point, player, 18);
const requirements = (value) => Array.isArray(value) ? value : value ? [value] : [];
const reachable = (entity, player) => player.grounded && sameLevel(entity, player, 18);
const drainedWaterY = (entity) => entity.y + (entity.h ?? 126) + 52;

function makeEntity(source) {
  return {
    ...source,
    w: source.w ?? (source.type === "gate" ? 56 : undefined),
    startX: source.x,
    startY: source.y,
    active: false,
    alert: 0,
    timer: 0,
    progress: 0,
  };
}

export class Adventure {
  constructor(stage, saved) {
    this.stage = stage;
    this.entities = (stage.entities ?? []).map(makeEntity);
    this.crows = this.entities.filter(({ type }) => type === "crow");
    this.crates = this.entities.filter(({ type }) => type === "crate");
    this.covers = this.entities.filter(({ type }) => type === "cover");
    this.rainShelter = this.covers.find(({ variant }) => variant === "rain-shelter");
    this.plates = this.entities.filter(({ type }) => type === "plate");
    this.melodies = new Map(this.entities
      .filter(({ type }) => type === "melody")
      .map((entity) => [entity.id, entity]));
    this.carriers = this.entities.filter(({ type }) => type === "basket" || type === "boat");
    this.checkpoints = stage.checkpoints?.length ? stage.checkpoints : [stage.spawn];
    this.checkpointIndex = Number.isSafeInteger(saved?.checkpoint)
      && saved.checkpoint >= 0 && saved.checkpoint < this.checkpoints.length
      ? saved.checkpoint : 0;
    this.checkpoint = this.checkpoints[this.checkpointIndex];
    const allowed = new Set(this.entities
      .filter((entity) => entity === this.rainShelter
        || ["plate", "rope", "guardian", "bell", "lantern", "kitten", "mouse", "valve", "melody"].includes(entity.type))
      .map((entity) => entity.type === "kitten" ? entity.id : control(entity)));
    this.solved = new Set(saved?.stage === stage.id && Array.isArray(saved.switches)
      ? saved.switches.filter((value) => allowed.has(value)) : []);
    if (saved?.stage !== stage.id) {
      this.checkpointIndex = 0;
      this.checkpoint = this.checkpoints[0];
    }
    this.switches = new Set(this.solved);
    if (this.rainShelter && this.solved.has(control(this.rainShelter))) {
      this.rainShelter.active = true;
      this.rainShelter.progress = 1;
      this.rainShelter.timer = 1;
    }
    this.time = 0;
    this.meow = null;
    this.tug = 0;
    this.turningValve = null;
    this.completed = false;
    this.stats = { ...initialStats };
    for (const key of Object.keys(initialStats)) {
      const value = saved?.stats?.[key];
      if (saved?.stage === stage.id && Number.isSafeInteger(value) && value >= 0)
        this.stats[key] = value;
    }
    stage.platforms = stage.platforms.filter((surface) => !surface.adventure);
    let nextPlatformId = Math.min(0, ...stage.platforms.map(({ id }) => id)) - 1;
    for (const entity of this.carriers) {
      entity.w ??= entity.type === "basket" ? 100 : 138;
      entity.surface = {
        id: nextPlatformId--, x: entity.x - entity.w / 2, y: entity.y,
        w: entity.w, type: "wood", oneWay: true, adventure: true,
      };
      stage.platforms.push(entity.surface);
    }
    for (const entity of this.entities) {
      if (entity.type === "valve" || entity.type === "melody") {
        entity.active = this.solved.has(control(entity));
        if (entity.active) entity.progress = entity.sequence?.length ?? 1;
      }
      if (entity.type === "chime") {
        entity.rungAt = null;
        this.updateChime(entity);
      }
      if (entity.type === "flood" && entity.drain && this.isOpen(entity.drain)) {
        entity.drained = true;
        entity.waterY = drainedWaterY(entity);
      }
      if (entity.type === "mouse") {
        entity.active = this.solved.has(control(entity));
        entity.progress = Number(entity.active);
        entity.dir = 1;
        if (entity.active) entity.x = entity.burrowX;
      }
      if (entity.type === "fragile") {
        entity.surface = stage.platforms.find(({ id }) => id === entity.platformId);
        if (entity.surface) {
          entity.intact = `fragile:${entity.id}`;
          entity.surface.requires = entity.intact;
          entity.surface.oneWay = true;
          entity.surface.fragile = true;
          this.switches.add(entity.intact);
          entity.x = entity.surface.x;
          entity.y = entity.surface.y;
          entity.w = entity.surface.w;
        }
      }
      if (entity.type === "kitten") {
        entity.active = this.solved.has(entity.id);
        entity.delivered = entity.active;
        entity.dir = 1;
        entity.stride = 0;
        if (entity.delivered && stage.exit) {
          entity.x = stage.exit.x;
          entity.y = stage.exit.y;
        } else if (saved?.stage === stage.id && Array.isArray(saved.kittens)) {
          const point = saved.kittens.find((item) => item?.id === entity.id);
          if (Number.isFinite(point?.x) && Number.isFinite(point.y)
            && point.x >= 0 && point.x < stage.end && this.groundAt(point.x, point.y, 3)) {
            entity.active = true;
            entity.x = point.x;
            entity.y = point.y;
          }
        }
      }
    }
    for (const plate of this.plates) {
      if (!this.solved.has(control(plate))) continue;
      const crate = this.crates
        .filter((item) => !item.latched && sameLevel(plate, item, 28))
        .sort((a, b) => distance(a, plate) - distance(b, plate))[0];
      if (crate) this.latchCrate(crate, plate);
    }
  }

  get objective() {
    return this.completed ? "Путь открыт." : this.stage.goal ?? "Найди выход.";
  }

  isOpen(conditions) {
    return requirements(conditions).every((id) => this.switches.has(id));
  }

  latchCrate(crate, plate) {
    crate.x = plate.x;
    crate.y = plate.y;
    crate.latched = true;
  }

  activate(id, type, result) {
    if (this.solved.has(id)) return;
    this.solved.add(id);
    this.switches.add(id);
    this.stats.puzzles++;
    result.interacted = true;
    result.notice = notices[type];
  }

  reset() {
    this.grab = null;
    this.turningValve = null;
    this.meow = null;
    this.tug = 0;
    this.stats.resets++;
    for (const entity of this.entities) {
      entity.alert = 0;
      entity.timer = 0;
      entity.progress = 0;
      if ((entity.type === "valve" || entity.type === "melody") && entity.active)
        entity.progress = entity.sequence?.length ?? 1;
      if (entity.type === "chime") {
        entity.rungAt = null;
        this.updateChime(entity);
      }
      if (entity === this.rainShelter && entity.active) {
        entity.progress = 1;
        entity.timer = 1;
      }
      if (entity.type === "mouse") {
        entity.progress = Number(entity.active);
        entity.x = entity.active ? entity.burrowX : entity.startX;
      }
      if (entity.type === "crow") entity.distractedUntil = 0;
      if (entity.intact) this.switches.add(entity.intact);
      if (entity.type === "crate" && !entity.latched) {
        entity.x = entity.startX;
        entity.y = entity.startY;
      }
      if (entity.type === "kitten" && !entity.delivered) {
        if (entity.jump) {
          entity.x = entity.jump.x;
          entity.y = entity.jump.y;
        }
        entity.jump = null;
        entity.waiting = false;
      }
    }
    for (const plate of this.plates)
      if (!this.solved.has(control(plate))) this.switches.delete(control(plate));
  }

  nearby(player) {
    let nearest;
    let best = Infinity;
    for (const entity of this.entities) {
      if (!ranges[entity.type] || !sameLevel(entity, player)) continue;
      if (["mouse", "valve", "chime"].includes(entity.type) && !reachable(entity, player)) continue;
      if (entity.type === "chime") {
        const melody = this.melodies.get(entity.puzzle);
        if (!melody?.sequence?.length || this.solved.has(control(melody))) continue;
      }
      if (entity.type === "crate" ? entity.latched : entity.type === "kitten"
        ? entity.active : this.solved.has(control(entity))) continue;
      const gap = distance(entity, player);
      if (gap <= ranges[entity.type] && gap < best) {
        nearest = entity;
        best = gap;
      }
    }
    return nearest;
  }

  activePrompt(player) {
    const shelter = this.rainShelter;
    if (shelter && !shelter.active && this.underRainShelter(player)) {
      return "Под корнями сухо. Подожди, пока ливень стихнет.";
    }
    const near = this.grab?.entity ?? this.nearby(player);
    if (near?.type === "chime") return `Нажми E, чтобы ударить в колокол ${near.note}`;
    if (near) return prompts[near.type];
    for (const melody of this.melodies.values()) {
      if (!melody.active && reachable(melody, player) && distance(melody, player) <= 95) {
        return `Сыграй по порядку ${melody.sequence.join(" → ")}`;
      }
    }
    if (shelter && !shelter.active && distance(shelter, player) < 280)
      return "Пережди ливень под выступом корней.";
    const hazard = this.entities.find((entity) =>
      entity !== shelter && ["beam", "train", "cover", "flood"].includes(entity.type)
      && within(entity, player.x, 70) && sameLevel(entity, player, 150));
    if (hazard?.type === "beam") return "Удерживай Ctrl для медленного шага по балке";
    if (hazard?.type === "cover") return "Удерживай S, чтобы пригнуться в укрытии";
    if (hazard?.type === "train" && hazard.active) return "Дождись, пока поезд пройдёт";
    if (hazard?.type === "flood" && hazard.active) return "Пережди прилив на верхнем настиле";
    if (this.stage.exit && !this.isOpen(this.stage.exit.requires)
      && distance(this.stage.exit, player) < 125) {
      return this.entities.some((entity) => entity.type === "mouse" && !entity.active
        && requirements(this.stage.exit.requires).includes(control(entity)))
        ? "Царапни мышку у заслонки, чтобы открыть проход." : this.objective;
    }
    return "";
  }

  serialize() {
    return {
      stage: this.stage.id,
      checkpoint: this.checkpointIndex,
      switches: [...this.solved],
      kittens: this.entities.filter((entity) =>
        entity.type === "kitten" && entity.active && !entity.delivered)
        .map(({ id, x, y, jump }) => ({ id, x: jump?.x ?? x, y: jump?.y ?? y })),
      stats: { ...this.stats },
    };
  }

  snapshot() {
    return {
      ...this.serialize(),
      switches: [...this.switches],
      completed: this.completed,
      objective: this.objective,
      time: this.time,
      entities: this.entities.map(({
        id, type, x, y, w, active, progress, alert, waiting, phase, rungAt, drained, waterY,
      }) => ({ id, type, x, y, w, active, progress, alert, waiting, phase, rungAt, drained, waterY })),
    };
  }

  update(player, input, dt) {
    const result = {};
    if (this.completed || dt <= 0) return result;
    this.time += dt;
    this.tug = 0;
    const move = Number(!!input.right) - Number(!!input.left);
    this.interact(player, input, move, dt, result);
    for (const plate of this.plates) this.weigh(plate, player, result);
    if (this.rainShelter) this.waitForRain(player, dt, result);
    for (const entity of this.entities) {
      switch (entity.type) {
        case "basket":
        case "boat": this.ride(entity, player, result); break;
        case "mouse": this.moveMouse(entity, dt); break;
        case "chime": this.updateChime(entity); break;
        case "guardian": this.wake(entity, result); break;
        case "kitten": this.follow(entity, player, dt, result); break;
        case "crow": this.patrol(entity, player, input, dt, result); break;
        case "wind":
        case "beam": this.gust(entity, player, input, dt, result); break;
        case "train":
        case "flood": this.timedHazard(entity, player, input, dt, result); break;
        case "fragile": this.crumble(entity, player, dt, result); break;
        case "gate": this.gate(entity, player); break;
      }
    }
    const exit = this.stage.exit;
    if (result.reset || !player.grounded) return result;
    const reached = this.checkpoints.findLastIndex((point, index) =>
      index > this.checkpointIndex && atCheckpoint(point, player));
    if (reached >= 0) {
      this.checkpointIndex = reached;
      this.checkpoint = this.checkpoints[reached];
      result.notice ??= "Фонарь запомнил твой путь.";
    }
    if (exit && distance(exit, player) < (exit.w ?? 55) && sameLevel(exit, player, 40)
      && this.isOpen(exit.requires)) {
      this.completed = true;
      result.completed = true;
    }
    return result;
  }

  interact(player, input, move, dt, result) {
    const near = this.nearby(player);
    if (!input.interact || !player.grounded) this.grab = null;
    if (!this.grab && input.interact && player.grounded
      && (near?.type === "crate" || near?.type === "rope")) {
      this.grab = { entity: near, side: Math.sign(player.x - near.x) || -1 };
    }
    if (this.grab?.entity.type === "crate" && move) this.push(player, move, dt);
    if (this.grab?.entity.type === "rope") this.pull(player, move, dt, result);
    const valve = !this.grab && input.interact && near?.type === "valve" ? near : null;
    if (this.turningValve && this.turningValve !== valve && !this.turningValve.active)
      this.turningValve.progress = 0;
    this.turningValve = valve;
    if (valve) {
      valve.progress = Math.min(1, valve.progress + dt / valveTurnTime);
      if (valve.progress >= 1) {
        valve.active = true;
        this.activate(control(valve), "valve", result);
      }
    }
    for (const entity of this.entities) {
      if (entity.type === "rope" && entity !== this.grab?.entity && !this.solved.has(control(entity)))
        entity.progress = Math.max(0, entity.progress - dt * 0.8);
    }
    if (!input.action) return;
    if (near?.type === "crate" || near?.type === "rope" || near?.type === "valve" || result.interacted) return;
    if (near?.type === "chime") {
      this.ringChime(near, result);
      return;
    }
    if (near?.type === "mouse") {
      const dir = Math.sign(near.x - player.x) || player.dir || 1;
      const turning = (player.rig?.direction ?? player.dir) !== dir;
      near.active = true;
      near.fleeFrom = near.x;
      near.timer = turning ? -0.36 : -0.13;
      result.scratch = { dir, reach: distance(near, player), turning };
      const flag = control(near);
      this.activate(flag, "mouse", result);
      if (requirements(this.stage.exit?.requires).includes(flag) && this.isOpen(this.stage.exit.requires))
        result.notice = "Мышка юркнула в норку. Проход открыт.";
      return;
    }
    if (near?.type === "bell" || near?.type === "lantern") {
      this.activate(control(near), near.type, result);
      if (near.type === "bell") {
        near.rungAt = this.time;
        this.distract(near.x, near.y, near.range ?? 620, near.duration ?? 6.5);
      }
      return;
    }
    this.stats.meows++;
    result.meowed = true;
    this.meow = { x: player.x, y: player.y - 36, time: this.time };
    this.distract(player.x, player.y, 230, 2.8);
    const kitten = near?.type === "kitten" ? near : this.entities.find((entity) =>
      entity.type === "kitten" && !entity.active && distance(entity, player) < 180
      && sameLevel(entity, player, 85));
    if (kitten) {
      kitten.active = true;
      result.interacted = true;
      result.notice = notices.kitten;
    }
  }

  updateChime(chime) {
    const melody = this.melodies.get(chime.puzzle);
    chime.active = Boolean(melody && this.solved.has(control(melody)))
      || (chime.rungAt !== null && this.time - chime.rungAt < chimeRingTime);
  }

  ringChime(chime, result) {
    const melody = this.melodies.get(chime.puzzle);
    const { sequence, progress } = melody;
    result.chime = chime.note;
    chime.rungAt = this.time;
    const correct = chime.note === sequence[progress];
    melody.progress = correct ? progress + 1 : Number(chime.note === sequence[0]);
    if (melody.progress === sequence.length) {
      melody.active = true;
      this.activate(control(melody), "melody", result);
    } else {
      result.notice = correct
        ? `Верно. Звон ${melody.progress} из ${sequence.length}.`
        : melody.progress ? "Слышен первый звон. Продолжай мелодию." : "Попробуй сыграть сначала.";
    }
  }

  distract(x, y, range, duration) {
    for (const crow of this.crows) {
      if (Math.abs(crow.x - x) > range || Math.abs(crow.y - y) > 160) continue;
      crow.distractedUntil = this.time + duration;
      crow.lureX = x;
      crow.alert = 0;
      this.stats.distractions++;
    }
  }

  groundAt(x, y, tolerance = 24, margin = 0) {
    let best;
    for (const surface of this.stage.platforms) {
      if (!within(surface, x, -margin) || !this.isOpen(surface.requires)
        || Math.abs(surface.y - y) > tolerance) continue;
      if (!best || Math.abs(surface.y - y) < Math.abs(best.y - y)) best = surface;
    }
    return best;
  }

  push(player, move, dt) {
    const { entity: crate, side } = this.grab;
    const half = (crate.w ?? 50) / 2;
    if (distance(crate, player) > half + 58 || !sameLevel(crate, player, 40)) {
      this.grab = null;
      return;
    }
    if (distance(crate, player) > half + 29 && move === -side) return;
    const next = crate.x + move * (crate.speed ?? 112) * dt;
    const support = this.groundAt(next, crate.y, 22, half * 0.56);
    const space = !this.crates.some((other) =>
      other !== crate && sameLevel(other, crate, 26)
      && Math.abs(next - other.x) < half + (other.w ?? 50) / 2);
    if (support && space) {
      crate.x = next;
      crate.y = support.y;
    }
    const grip = half + 24;
    if (move === -side && (player.x - crate.x) * side < grip)
      player.x = crate.x + side * grip;
    if (move === side && (player.x - crate.x) * side > grip + 4)
      player.x = crate.x + side * (grip + 4);
    player.vx = clamp(player.vx, -112, 112);
  }

  pull(player, move, dt, result) {
    const { entity: rope, side } = this.grab;
    if (!sameLevel(rope, player, 46) || distance(rope, player) > 158) {
      this.grab = null;
      return;
    }
    rope.gripX = player.x - rope.x - side * 23;
    const direction = rope.pullDir ?? side;
    if (move !== direction) return;
    this.tug = 1;
    rope.progress = clamp(rope.progress + dt / (rope.duration ?? 0.64), 0, 1);
    player.vx = clamp(player.vx, -85, 85);
    if (rope.progress >= 1) {
      this.activate(control(rope), "rope", result);
      this.grab = null;
    }
  }

  weigh(plate, player, result) {
    const switchId = control(plate);
    const crate = this.crates.find((item) =>
      !item.latched && distance(plate, item) <= (plate.w ?? 62) * 0.28
      && sameLevel(plate, item, 18));
    if (crate && !this.solved.has(switchId)) {
      this.latchCrate(crate, plate);
      if (this.grab?.entity === crate) this.grab = null;
      this.activate(switchId, "plate", result);
    }
    plate.active = this.solved.has(switchId) || (
      player.grounded && distance(plate, player) <= (plate.w ?? 62) / 2
      && sameLevel(plate, player, 12));
    if (plate.active) this.switches.add(switchId);
    else this.switches.delete(switchId);
  }

  get rainStrength() {
    const shelter = this.rainShelter;
    if (!shelter) return 0;
    return shelter.active ? clamp(1 - shelter.timer, 0, 1) * 0.45 : 1 - shelter.progress * 0.55;
  }

  underRainShelter(player) {
    const shelter = this.rainShelter;
    return shelter && player.grounded && within(shelter, player.x, -9) && sameLevel(shelter, player, 18);
  }

  waitForRain(player, dt, result) {
    const shelter = this.rainShelter;
    if (shelter.active) {
      shelter.timer = Math.min(1, shelter.timer + dt);
      return;
    }
    shelter.progress = this.underRainShelter(player) ? Math.min(1, shelter.progress + dt / 2.4) : 0;
    if (shelter.progress < 1) return;
    shelter.active = true;
    this.activate(control(shelter), "cover", result);
    result.sheltered = true;
    result.notice = this.isOpen(this.stage.exit?.requires)
      ? "Ливень стих. Проход открыт." : "Ливень стих. Можно выходить.";
  }

  moveMouse(entity, dt) {
    if (entity.active) {
      if (entity.progress === 1) return;
      entity.timer += dt;
      entity.progress = clamp(entity.timer / 0.43, 0, 1);
      entity.dir = Math.sign(entity.burrowX - entity.fleeFrom) || entity.dir;
      entity.x = lerp(entity.fleeFrom, entity.burrowX, entity.progress * (2 - entity.progress));
    } else {
      const x = entity.startX + Math.sin(this.time * 2.6) * (entity.range ?? 12);
      entity.dir = Math.sign(x - entity.x) || entity.dir;
      entity.x = x;
    }
  }

  carrierFor(player) {
    if (player.grounded) return this.carriers.find(({ surface }) => surface.id === player.platform);
  }

  ride(entity, player, result) {
    const { surface } = entity;
    const phase = elapsedIn(this.time, entity.period ?? 7.5, entity.offset ?? 0);
    const portion = (1 - Math.cos(phase * 2 * Math.PI)) / 2;
    const x = entity.startX + (entity.range ?? 280) * portion;
    const y = entity.startY - (entity.type === "basket" ? Math.sin(portion * Math.PI) * 15 : 0);
    const dx = x - entity.x, dy = y - entity.y;
    if (player.ledge?.platformId === surface.id) {
      for (const point of [player, player.ledge, player.hangStart, player.climbStart]) {
        if (!point) continue;
        point.x += dx;
        point.y += dy;
      }
    } else if (player.grounded && (player.platform === surface.id ||
      (player.platform == null && within(surface, player.x) && sameLevel(surface, player, 2)))) {
      player.x += dx;
      player.y += dy;
      result.carrier = { id: surface.id, x: dx, y: dy };
    }
    entity.x = x;
    entity.y = y;
    surface.x = x - surface.w / 2;
    surface.y = y;
    entity.phase = phase;
  }

  wake(entity, result) {
    entity.active = this.isOpen(entity.requires);
    if (entity.active) this.activate(control(entity), "guardian", result);
  }

  sheltered(player, input) {
    return input.down && player.grounded && this.covers.some((cover) =>
      within(cover, player.x) && sameLevel(cover, player, 28));
  }

  patrol(crow, player, input, dt, result) {
    crow.phase = elapsedIn(this.time, crow.period ?? 7.2, crow.offset ?? 0);
    const distracted = this.time < (crow.distractedUntil ?? 0);
    crow.active = distracted || !!crow.requires && this.isOpen(crow.requires);
    const patrolX = crow.x + Math.sin(crow.phase * 2 * Math.PI) * (crow.range ?? 300) / 2;
    const patrolY = crow.y - (crow.h ?? 111) + Math.sin(this.time * 2.9) * 14;
    const oldX = crow.patrolX ?? patrolX;
    const targetX = distracted ? lerp(patrolX, crow.lureX, 0.6) : patrolX;
    crow.patrolX = damp(oldX, targetX, 5, dt);
    crow.patrolY = damp(crow.patrolY ?? patrolY, patrolY - (crow.active ? 36 : 0), 5, dt);
    if (Math.abs(crow.patrolX - oldX) > 0.025) crow.dir = Math.sign(crow.patrolX - oldX);
    const spotted = !crow.active && !this.sheltered(player, input) && sameLevel(crow, player, 114)
      && Math.abs(crow.patrolX - player.x) < (crow.sight ?? 112);
    const warning = 0.2;
    const old = crow.alert;
    crow.alert = clamp(crow.alert + dt * (spotted ? 1 / (crow.duration ?? 1.15) : -1.6), 0, 1);
    if (old < warning && crow.alert >= warning) result.notice = "Ворона заметила движение. Пригнись в укрытии или мяукни.";
    if (crow.alert >= 1) this.hazardReset(result, "Ворона прогнала тебя к фонарю.");
  }

  gust(entity, player, input, dt, result) {
    const beam = entity.type === "beam";
    const period = entity.period ?? (beam ? 3.7 : 4.5);
    const gust = elapsedIn(this.time, period, entity.offset ?? 0);
    entity.active = gust > 0.23 && gust < 0.23 + Math.min(0.7, (entity.duration ?? period * 0.49) / period);
    const inside = within(entity, player.x) && sameLevel(entity, player, beam ? 19 : entity.h ?? 145);
    if (!beam) {
      if (entity.active && inside) player.vx += (entity.force ?? -550) * dt * (input.slow ? 0.24 : 1);
      return;
    }
    const old = entity.progress;
    const unsteady = inside && player.grounded && !input.slow && (Math.abs(player.vx) > 115 || entity.active);
    entity.progress = clamp(old + dt * (unsteady ? 0.95 : -1.9), 0, 1);
    if (old < 0.18 && entity.progress >= 0.18) result.notice = "Балка дрожит. Перейди на медленный шаг.";
    if (entity.progress >= 1) this.hazardReset(result, "Порыв ветра сбил тебя с балки.");
  }

  timedHazard(entity, player, input, dt, result) {
    const train = entity.type === "train";
    if (!train && entity.drain && this.isOpen(entity.drain)) {
      const bottom = drainedWaterY(entity);
      entity.waterY = damp(entity.waterY ?? bottom, bottom, 1.8, dt);
      entity.drained = true;
      entity.active = false;
      entity.warning = false;
      entity.alert = 0;
      return;
    }
    if (!train && entity.drain) entity.drained = false;
    const period = entity.period ?? (train ? 8.6 : 8);
    const phase = elapsedIn(this.time, period, entity.offset ?? 0);
    entity.phase = phase;
    let dangerous;
    if (train) {
      entity.warning = phase >= 0.27 && phase < 0.44;
      entity.active = phase >= 0.44 && phase < 0.82;
      const length = entity.length ?? 196;
      entity.trainX = entity.x - length + (entity.w + length) * clamp((phase - 0.44) / 0.38, 0, 1);
      dangerous = entity.active && !this.sheltered(player, input) && within(entity, player.x)
        && player.y >= entity.y - 64 && player.y <= entity.y + 38
        && player.x > entity.trainX - 10 && player.x < entity.trainX + length + 10;
      if (dangerous) {
        const side = player.x < entity.x + entity.w / 2 ? -1 : 1;
        player.vx = side * Math.max(45, Math.abs(player.vx) * 0.42);
      }
    } else {
      const height = entity.h ?? 126;
      const high = clamp((entity.duration ?? period * 0.2) / period, 0.08, 0.62);
      const ebb = clamp((Math.abs(0.5 - phase) - high / 2) / ((1 - high) / 2), 0, 1);
      const rise = (1 + Math.cos(ebb * Math.PI)) / 2;
      entity.waterY = entity.y + height * (1 - rise);
      entity.warning = phase < 0.5 && rise > 0.25 && rise <= 0.57;
      entity.active = rise > 0.57;
      dangerous = within(entity, player.x) && player.y > entity.waterY + 10;
    }
    const old = entity.alert;
    entity.alert = clamp(entity.alert + dt * (dangerous ? (train ? 3.1 : 2.3) : -3.2), 0, 1);
    if (old === 0 && dangerous) result.notice = train ? "Поезд на переезде!" : "Вода поднялась. Прыгай выше!";
    if (entity.alert >= 1) this.hazardReset(result, train ? "Поезд закрыл переезд." : "Прилив вернул тебя к фонарю.");
  }

  crumble(entity, player, dt, result) {
    if (!entity.surface) return;
    if (entity.timer > 0) {
      entity.timer = Math.max(0, entity.timer - dt);
      if (!entity.timer) {
        this.switches.add(entity.intact);
        entity.progress = 0;
        entity.active = false;
      }
      return;
    }
    const old = entity.progress;
    const standing = player.grounded && player.platform === entity.surface.id;
    entity.progress = clamp(old + dt * (standing ? 1 / (entity.duration ?? 1.15) : -1.6), 0, 1);
    if (old < 0.16 && entity.progress >= 0.16) result.notice = "Доски трещат. Не стой на месте.";
    if (entity.progress >= 1) {
      entity.active = true;
      entity.timer = 3.3;
      this.switches.delete(entity.intact);
    }
  }

  gate(entity, player) {
    entity.active = this.isOpen(entity.requires ?? entity.controls);
    if (entity.active || !sameLevel(entity, player, entity.h ?? 176)) return;
    if (player.x > entity.x - 16 && player.x < entity.x + entity.w + 16) {
      const side = player.x < entity.x + entity.w / 2 ? -1 : 1;
      player.x = side < 0 ? entity.x - 16 : entity.x + entity.w + 16;
      player.vx = 0;
    }
  }

  follow(kitten, player, dt, result) {
    if (!kitten.active || kitten.delivered) return;
    const exit = this.stage.exit;
    const door = this.entities.find((entity) =>
      entity.type === "gate" && requirements(entity.requires ?? entity.controls).includes(kitten.id));
    const destination = door ?? exit;
    const goal = destination && this.isOpen(
      requirements(destination.requires ?? destination.controls).filter((id) => id !== kitten.id));
    const target = goal && distance(destination, player) < 85 ? destination.x : player.x;
    const delta = target - kitten.x;
    if (kitten.jump) {
      const jump = kitten.jump;
      jump.time = Math.min(jump.duration, jump.time + dt);
      const t = jump.time / jump.duration;
      kitten.x = lerp(jump.x, jump.endX, t);
      kitten.y = lerp(jump.y, jump.endY, t) - Math.sin(Math.PI * t) * 44;
      if (t >= 1) kitten.jump = null;
    } else if (Math.abs(delta) > (goal && target === destination.x ? 10 : 52)) {
      kitten.dir = Math.sign(delta);
      const next = kitten.x + kitten.dir * Math.min(Math.abs(delta), (kitten.speed ?? 155) * dt);
      const surface = this.groundAt(next, kitten.y, 19);
      const blocked = this.entities.some((entity) => entity.type === "gate" && !entity.active && within(entity, next, 10));
      kitten.waiting = !surface || blocked;
      if (!kitten.waiting) {
        kitten.stride += Math.abs(next - kitten.x) / 33;
        kitten.x = next;
        kitten.y = surface.y;
      } else if (!blocked) this.kittenHop(kitten);
    } else kitten.waiting = false;
    if (goal && distance(destination, kitten) < (door ? 38 : 25)
      && sameLevel(destination, kitten, 26) && !kitten.jump) {
      kitten.delivered = true;
      this.activate(kitten.id, "kitten", result);
      result.notice = "Котёнок добрался до выхода.";
    }
  }

  kittenHop(kitten) {
    const bank = this.groundAt(kitten.x, kitten.y, 20);
    const ahead = this.stage.platforms
      .filter((surface) => surface !== bank && !surface.adventure && !surface.fragile)
      .map((surface) => ({
        surface,
        gap: kitten.dir === 1 ? surface.x - kitten.x : kitten.x - (surface.x + surface.w),
      }))
      .filter(({ surface, gap }) => gap >= -2 && gap < 143 && Math.abs(surface.y - kitten.y) <= 72)
      .sort((a, b) => a.gap - b.gap)[0];
    if (!ahead || !this.isOpen(ahead.surface.requires)) return;
    const endX = kitten.x + kitten.dir * (ahead.gap + 12);
    kitten.jump = {
      x: kitten.x, y: kitten.y, endX, endY: ahead.surface.y,
      time: 0, duration: Math.max(0.20, Math.abs(endX - kitten.x) / 205),
    };
    kitten.waiting = false;
  }

  hazardReset(result, notice) {
    result.reset = true;
    result.notice = notice;
  }
}
