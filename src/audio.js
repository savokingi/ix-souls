const SILENCE = 0.0001;
const MAX_VOICES = 24;
const AMBIENCE = {
  roofs: { wind: 0.028, filter: 340, notes: [146.83, 220, 293.66] },
  forest: { wind: 0.046, filter: 470, notes: [130.81, 196, 261.63] },
  saltworks: { wind: 0.042, filter: 410, notes: [110, 164.81, 220] },
  belfry: { wind: 0.022, filter: 290, notes: [130.81, 155.56, 196] },
};
const MEOWS = [
  { until: 140, duration: 0.18, pitch: 445, peak: 618, end: 365, attack: 0.023, formant: 1100 },
  { until: 330, duration: 0.30, pitch: 365, peak: 524, end: 258, attack: 0.044, formant: 940 },
  { until: 600, duration: 0.46, pitch: 305, peak: 490, end: 275, attack: 0.061, formant: 1010 },
  { until: 950, duration: 0.64, pitch: 380, peak: 580, end: 230, attack: 0.085, formant: 1050 },
  { until: Infinity, duration: 0.91, pitch: 265, peak: 455, end: 175, attack: 0.11, formant: 870 },
];

function clamp(value, minimum, maximum, fallback = minimum) {
  return Number.isFinite(value)
    ? Math.min(maximum, Math.max(minimum, value))
    : fallback;
}

export class AudioEngine {
  constructor() {
    this.context = null;
    this.gesture = null;
    this.muted = false;
    this.available = true;
    this.voices = 0;
    this.biome = "roofs";
    this.ambientDelay = 4;
    this.stepDelay = 0;
    this.stepSide = false;
    this.meowSources = new Set();
    this.meowStartedAt = 0;
  }

  async unlock() {
    if (!this.available) return false;
    if (this.context?.state === "running") return true;
    if (this.gesture) return this.gesture;

    if (!this.context) {
      const AudioContext =
        globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!AudioContext) {
        this.available = false;
        return false;
      }

      try {
        this.context = new AudioContext();
        this.createGraph();
      } catch {
        this.available = false;
        if (this.context) {
          void this.context.close().catch(() => {});
          this.context = null;
        }
        return false;
      }
    }

    this.gesture = this.context
      .resume()
      .then(
        () => this.context.state === "running",
        () => false,
      )
      .finally(() => {
        this.gesture = null;
      });
    return this.gesture;
  }

  createGraph() {
    const context = this.context;
    this.master = context.createGain();
    this.master.gain.value = this.muted ? 0 : 0.18;
    this.master.connect(context.destination);

    this.noiseBuffer = context.createBuffer(
      1,
      context.sampleRate * 2,
      context.sampleRate,
    );
    const samples = this.noiseBuffer.getChannelData(0);
    let filtered = 0;
    for (let i = 0; i < samples.length; i++) {
      filtered = filtered * 0.78 + (Math.random() * 2 - 1) * 0.22;
      samples[i] = filtered;
    }

    const wind = context.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    this.windFilter = context.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = AMBIENCE.roofs.filter;
    this.windFilter.Q.value = 0.52;
    this.windGain = context.createGain();
    this.windGain.gain.value = AMBIENCE.roofs.wind;
    wind.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    wind.start();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (!this.context) return;
    const now = this.context.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.18, now, 0.025);
  }

  get audible() {
    return !this.muted && this.context?.state === "running";
  }

  update(dt, { biome, speed, grounded,footfalls, rain = 0 } = {}) {
    if (!this.audible) return;
    const elapsed = clamp(dt, 0, 0.12);
    const name = Object.hasOwn(AMBIENCE, biome) ? biome
      : typeof biome === "string" && /forest|wood|grove/i.test(biome) ? "forest" : "roofs";
    const scene = AMBIENCE[name];
    const rainLevel = Math.round(clamp(rain, 0, 1) * 12) / 12;
    if (this.biome !== name || this.rainLevel !== rainLevel) {
      const now = this.context.currentTime;
      const fade = rainLevel > 0 || this.rainLevel > 0 ? 0.28 : 1.4;
      this.windGain.gain.setTargetAtTime(scene.wind + rainLevel * 0.17, now, fade);
      this.windFilter.frequency.setTargetAtTime(scene.filter + rainLevel * 1250, now, fade);
      this.biome = name;
      this.rainLevel = rainLevel;
    }

    this.ambientDelay -= elapsed;
    if (this.ambientDelay <= 0) {
      const frequency =
        scene.notes[Math.floor(Math.random() * scene.notes.length)];
      this.tone(frequency, 2.4, 0.043, { attack: 0.8 });
      this.tone(frequency * 2, 1.8, 0.012, { attack: 0.6, delay: 0.26 });
      this.ambientDelay = 6 + Math.random() * 6;
    }

    // Sounds follow actual near-paw contacts from the anatomical animator.
    // The fallback timer is retained for standalone consumers of AudioEngine.
    if(Array.isArray(footfalls)){
      for(const foot of footfalls)if(foot.kind==='step'&&!foot.far){
        const frequency=(name==='forest'?510:760)+(foot.front?110:0);
        this.noise(.045,.033+Math.min(Math.abs(speed||0)/318,1)*.025,frequency);
      }
      return;
    }
    this.stepDelay = Math.max(0, this.stepDelay - elapsed);
    const movement = Math.abs(clamp(speed, -1200, 1200, 0));
    if (grounded && movement >= 10 && this.stepDelay === 0) {
      const pace = clamp(movement / 220, 0.15, 1);
      const frequency =
        (name === "forest" ? 510 : 760) + (this.stepSide ? 125 : 0);
      this.noise(0.06, 0.055 + pace * 0.033, frequency);
      this.stepSide = !this.stepSide;
      this.stepDelay = 0.38 - pace * 0.2;
    }
  }

  jump() {
    this.tone(138, 0.16, 0.12, { end: 228, attack: 0.018 });
    this.noise(0.075, 0.083, 690);
    this.stepDelay = 0.15;
  }

  land(strength = 1) {
    const impact = clamp(strength, 0, 1, 1);
    this.noise(0.09 + impact * 0.08, 0.09 + impact * 0.12, 380 + impact * 210);
    this.tone(88, 0.14, 0.035 + impact * 0.06, { end: 55 });
    this.stepDelay = 0.16;
  }

  collect() {
    this.tone(523.25, 0.28, 0.17);
    this.tone(783.99, 0.34, 0.105, { delay: 0.068 });
  }

  interact() {
    this.tone(293.66, 0.22, 0.12, { attack: 0.025 });
    this.tone(440, 0.34, 0.088, { attack: 0.045, delay: 0.08 });
  }

  bellNote(note) {
    const pitch = [261.63, 329.63, 392][note - 1];
    this.tone(pitch, 1.1, 0.2, { attack: 0.012 });
    this.tone(pitch * 2.01, 0.53, 0.1);
    this.tone(pitch * 3.06, 0.27, 0.055);
  }

  scratch() {
    this.noise(0.078, 0.079, 1840);
    this.tone(910, 0.08, 0.043, { end: 610, delay: 0.12 });
  }

  checkpoint() {
    this.chime([261.63, 392, 523.25], 0.08, 0.43);
  }

  finish() {
    this.chime([220, 329.63, 392, 523.25, 659.25], 0.125, 0.85);
  }

  startMeow(source, timeStamp) {
    if (this.meowSources.has(source)) return false;
    this.meowSources.add(source);
    if (this.meowSources.size > 1) return false;
    this.meowStartedAt = timeStamp;
    void this.unlock();
    return true;
  }

  async endMeow(source, timeStamp, cancelled = false) {
    if (!this.meowSources.delete(source) || this.meowSources.size || cancelled || this.muted) return;
    const heldMs = Math.max(0, timeStamp - this.meowStartedAt);
    if (this.audible || await this.unlock()) this.meow(heldMs);
  }

  cancelMeow() {
    this.meowSources.clear();
  }

  meow(heldMs) {
    const { pitch, duration, peak, end, attack, formant } =
      MEOWS.find(({ until }) => heldMs < until) ?? MEOWS.at(-1);
    this.tone(pitch, duration, 0.185, {
      type: "triangle",
      peak, end, attack, formant,
    });
    this.tone(pitch * 2, duration * 0.88, 0.036, {
      peak: peak * 2, end: end * 2, attack: attack * 1.4,
    });
    this.noise(duration * 0.57, 0.031, formant * 0.75);
  }

  chime(notes, interval, duration) {
    notes.forEach((frequency, index) => {
      this.tone(frequency, duration, 0.14 / (1 + index * 0.2), {
        attack: 0.028,
        delay: index * interval,
      });
    });
  }

  tone(frequency, duration, volume, options = {}) {
    if (!this.audible || this.voices >= MAX_VOICES) return;
    const {
      attack = 0.012,
      delay = 0,
      end,
      peak,
      formant,
      type = "sine",
    } = options;
    const context = this.context;
    const start = context.currentTime + 0.005 + delay;
    const source = context.createOscillator();
    source.type = type;
    source.frequency.setValueAtTime(frequency, start);
    if (peak)
      source.frequency.exponentialRampToValueAtTime(
        peak,
        start + duration * 0.32,
      );
    if (end)
      source.frequency.exponentialRampToValueAtTime(
        end,
        start + duration * 0.94,
      );
    let filter;
    if (formant) {
      filter = context.createBiquadFilter();
      filter.type = "peaking";
      filter.frequency.setValueAtTime(formant * 0.58, start);
      filter.frequency.exponentialRampToValueAtTime(formant, start + duration * 0.32);
      filter.frequency.exponentialRampToValueAtTime(formant * 0.62, start + duration * 0.9);
      filter.gain.value = 9;
    }
    this.playVoice(source, filter, start, duration, volume, attack);
  }

  noise(duration, volume, frequency) {
    if (!this.audible || this.voices >= MAX_VOICES) return;
    const context = this.context;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = frequency;
    filter.Q.value = 0.65;
    this.playVoice(
      source,
      filter,
      context.currentTime + 0.005,
      duration,
      volume,
      0.008,
      Math.random(),
    );
  }

  playVoice(source, filter, start, duration, volume, attack, offset) {
    const envelope = this.context.createGain();
    const end = start + duration;
    envelope.gain.setValueAtTime(SILENCE, start);
    envelope.gain.exponentialRampToValueAtTime(volume, start + attack);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, end);
    if (filter) {
      source.connect(filter);
      filter.connect(envelope);
    } else {
      source.connect(envelope);
    }
    envelope.connect(this.master);

    this.voices++;
    source.onended = () => {
      source.disconnect();
      filter?.disconnect();
      envelope.disconnect();
      this.voices--;
    };
    if (offset === undefined) source.start(start);
    else source.start(start, offset);
    source.stop(end + 0.01);
  }
}
