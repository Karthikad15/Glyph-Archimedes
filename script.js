"use strict";

/**
 * Obelisk-Etching Archimedes
 * Pure HTML5 Canvas, CSS, and Vanilla JS 2D Fantasy-Egyptian Physics Puzzle Game.
 */

const CANVAS_W = 960;
const CANVAS_H = 540;

const GAME_STATES = {
  MAIN_MENU: "title",
  PLAYING: "playing",
  PAUSED: "paused",
  LEVEL_COMPLETED: "victory",
  GAME_OVER: "gameover",
};

/* =========================================================
   1. Web Audio Synthesizer (Zero External Dependencies)
   ========================================================= */
class SoundEngine {
  constructor() {
    this.enabled = true;
    this.volume = 0.8;
    this.ambienceVolume = 0.8;
    this.ctx = null;
    this.masterGain = null;
    this.ambienceOsc = null;
    this.ambienceGain = null;
    this.waterGain = null;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? this.volume : 0;
        this.masterGain.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.ctx.currentTime, 0.05);
    }
  }

  setAmbienceVolume(val) {
    this.ambienceVolume = Math.max(0, Math.min(1, val));
    if (this.ambienceGain && this.ctx && this.enabled) {
      this.ambienceGain.gain.setTargetAtTime(0.024 * this.ambienceVolume, this.ctx.currentTime, 0.1);
    }
  }

  startAmbience(themeKey) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const freqs = {
      courtyard: 146.83,
      twinObelisks: 164.81,
      aqueduct: 130.81,
      sanctum: 110.0,
      celestialOasis: 174.61,
    };
    const freq = freqs[themeKey] || 146.83;

    if (!this.ambienceOsc) {
      this.ambienceOsc = ctx.createOscillator();
      this.ambienceGain = ctx.createGain();
      this.ambienceOsc.type = "sine";
      this.ambienceGain.gain.value = 0.001;
      this.ambienceOsc.connect(this.ambienceGain);
      this.ambienceGain.connect(this.masterGain);
      this.ambienceOsc.start();
    }
    this.ambienceOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.25);
    this.ambienceGain.gain.setTargetAtTime(0.024 * this.ambienceVolume, ctx.currentTime, 0.4);

    if (!this.waterGain) {
      const bufSize = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 720;
      filter.Q.value = 1.6;

      this.waterGain = ctx.createGain();
      this.waterGain.gain.value = 0.0;
      noise.connect(filter);
      filter.connect(this.waterGain);
      this.waterGain.connect(this.masterGain);
      noise.start();
    }
  }

  stopAmbience() {
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.2);
    }
    if (this.waterGain && this.ctx) {
      this.waterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.15);
    }
  }

  setWaterFlowing(isFlowing) {
    if (!this.waterGain || !this.ctx || !this.enabled) return;
    this.waterGain.gain.setTargetAtTime(isFlowing ? 0.022 : 0.0, this.ctx.currentTime, 0.18);
  }

  playTone(freq, duration, type = "sine", volume = 0.08, slideTo = null) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playTransition() {
    this.playTone(280, 0.28, "sine", 0.05, 520);
  }

  playClick() {
    this.playTone(420, 0.08, "triangle", 0.07, 260);
  }

  playPumpToggle(active) {
    if (active) {
      this.playTone(180, 0.18, "sawtooth", 0.05, 320);
      setTimeout(() => this.playTone(520, 0.14, "sine", 0.06, 680), 60);
    } else {
      this.playTone(300, 0.14, "triangle", 0.05, 140);
    }
  }

  playDiverter() {
    this.playTone(260, 0.12, "square", 0.04, 390);
  }

  playEtchChime(step) {
    const notes = [392, 440, 523.25, 587.33, 659.25, 783.99];
    const freq = notes[Math.min(step, notes.length - 1)];
    this.playTone(freq, 0.28, "sine", 0.07);
  }

  playVictory() {
    const chord = [392, 493.88, 587.33, 783.99];
    chord.forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.45, "triangle", 0.08), idx * 95);
    });
  }

  playGameOver() {
    this.playTone(220, 0.4, "sawtooth", 0.06, 110);
    setTimeout(() => this.playTone(164.8, 0.55, "sine", 0.07, 98), 180);
  }
}

/* =========================================================
   2. Fantasy-Egyptian Temple Area Themes
   ========================================================= */
const THEMES = {
  courtyard: {
    skyStops: ["#0d1638", "#342259", "#9e3f5c", "#e88446", "#ffd57e"],
    nebulaA: "rgba(92, 198, 255, 0.22)",
    nebulaB: "rgba(255, 168, 120, 0.2)",
    auroraColor: "rgba(88, 245, 224, 0.65)",
    moonX: 165,
    moonY: 88,
    moonColor: "rgba(130, 235, 255, 0.45)",
    sunX: 700,
    sunY: 162,
    sunCore: "#fff5cc",
    sunGlow: "rgba(255, 206, 107, 0.55)",
    starAlpha: 0.55,
    mistColor: "rgba(255, 198, 130, 0.22)",
    mountainFar: "#3b2c4f",
    mountainNear: "#5c3540",
    pyramidLight: "#e0a259",
    pyramidDark: "#7d4534",
    palaceLight: "#d99b52",
    palaceMid: "#9c6035",
    palaceDark: "#532c22",
    windowGlow: "#ffe28a",
    oasisTop: "#2de2d6",
    oasisDeep: "#0e5e73",
    foliageDark: "#164e3f",
    foliageLight: "#2ea36a",
    stoneLight: "#e3aa66",
    stoneBase: "#a86c39",
    stoneDark: "#4a2815",
    accentGold: "#f7cf72",
    runeColor: "#63f2ff",
  },
  twinObelisks: {
    skyStops: ["#0d1636", "#312357", "#8f3b5b", "#db6d48", "#ffc16e"],
    nebulaA: "rgba(255, 194, 102, 0.2)",
    nebulaB: "rgba(186, 102, 255, 0.2)",
    auroraColor: "rgba(255, 198, 105, 0.55)",
    moonX: 785,
    moonY: 82,
    moonColor: "rgba(255, 214, 135, 0.4)",
    sunX: 250,
    sunY: 155,
    sunCore: "#ffefc2",
    sunGlow: "rgba(255, 184, 92, 0.52)",
    starAlpha: 0.6,
    mistColor: "rgba(245, 166, 122, 0.22)",
    mountainFar: "#32254a",
    mountainNear: "#4f2c3c",
    pyramidLight: "#d4914e",
    pyramidDark: "#6e3b30",
    palaceLight: "#cc8b4a",
    palaceMid: "#8a5230",
    palaceDark: "#47241e",
    windowGlow: "#ffd975",
    oasisTop: "#28d6cf",
    oasisDeep: "#0c4e69",
    foliageDark: "#14473b",
    foliageLight: "#299464",
    stoneLight: "#d69a58",
    stoneBase: "#996033",
    stoneDark: "#422313",
    accentGold: "#f4c867",
    runeColor: "#5eeeff",
  },
  aqueduct: {
    skyStops: ["#09132b", "#1e2752", "#593463", "#b85c52", "#f2a463"],
    nebulaA: "rgba(255, 122, 138, 0.22)",
    nebulaB: "rgba(110, 178, 255, 0.2)",
    auroraColor: "rgba(166, 138, 255, 0.55)",
    moonX: 150,
    moonY: 78,
    moonColor: "rgba(205, 190, 255, 0.42)",
    sunX: 480,
    sunY: 168,
    sunCore: "#ffe4b5",
    sunGlow: "rgba(242, 164, 99, 0.48)",
    starAlpha: 0.72,
    mistColor: "rgba(186, 152, 196, 0.2)",
    mountainFar: "#222547",
    mountainNear: "#3c2a42",
    pyramidLight: "#bd8355",
    pyramidDark: "#5c3435",
    palaceLight: "#ba8152",
    palaceMid: "#7d4d38",
    palaceDark: "#3e2221",
    windowGlow: "#ffcf70",
    oasisTop: "#36e8dc",
    oasisDeep: "#0d5575",
    foliageDark: "#11423a",
    foliageLight: "#258c63",
    stoneLight: "#c78e58",
    stoneBase: "#8a5735",
    stoneDark: "#381f13",
    accentGold: "#efc062",
    runeColor: "#6bf7ff",
  },
  sanctum: {
    skyStops: ["#120924", "#3d1642", "#872348", "#cf4f38", "#ff9e52"],
    nebulaA: "rgba(125, 245, 210, 0.22)",
    nebulaB: "rgba(255, 110, 145, 0.24)",
    auroraColor: "rgba(94, 245, 194, 0.6)",
    moonX: 210,
    moonY: 84,
    moonColor: "rgba(165, 255, 224, 0.42)",
    sunX: 740,
    sunY: 172,
    sunCore: "#ffd694",
    sunGlow: "rgba(255, 130, 66, 0.55)",
    starAlpha: 0.78,
    mistColor: "rgba(224, 114, 98, 0.22)",
    mountainFar: "#2b1636",
    mountainNear: "#471b2d",
    pyramidLight: "#c97447",
    pyramidDark: "#5e2524",
    palaceLight: "#c77646",
    palaceMid: "#823d2a",
    palaceDark: "#3d1816",
    windowGlow: "#ffbe59",
    oasisTop: "#27d6d9",
    oasisDeep: "#0e4366",
    foliageDark: "#154236",
    foliageLight: "#298a5b",
    stoneLight: "#d1844d",
    stoneBase: "#8f4e2b",
    stoneDark: "#3b1b0e",
    accentGold: "#ffd269",
    runeColor: "#75f8ff",
  },
  celestialOasis: {
    skyStops: ["#060d24", "#12214d", "#2c3875", "#694985", "#d48872"],
    nebulaA: "rgba(88, 225, 255, 0.26)",
    nebulaB: "rgba(255, 210, 120, 0.24)",
    auroraColor: "rgba(105, 250, 255, 0.75)",
    moonX: 205,
    moonY: 76,
    moonColor: "rgba(135, 245, 255, 0.5)",
    sunX: 520,
    sunY: 145,
    sunCore: "#fff4d9",
    sunGlow: "rgba(170, 210, 255, 0.45)",
    starAlpha: 0.95,
    mistColor: "rgba(128, 196, 224, 0.2)",
    mountainFar: "#162142",
    mountainNear: "#272d54",
    pyramidLight: "#c49c6e",
    pyramidDark: "#4a3e5e",
    palaceLight: "#cfa56b",
    palaceMid: "#7d5b4f",
    palaceDark: "#332536",
    windowGlow: "#73f5ff",
    oasisTop: "#4cf5e8",
    oasisDeep: "#0c5785",
    foliageDark: "#0f4a43",
    foliageLight: "#27a87c",
    stoneLight: "#d9b073",
    stoneBase: "#8f6545",
    stoneDark: "#32211d",
    accentGold: "#ffe082",
    runeColor: "#82ffff",
  },
};

/* =========================================================
   3. Level Definitions (5 Distinct Temple Chambers)
   ========================================================= */
const LEVELS = [
  {
    id: 0,
    numeral: "I",
    name: "Forgotten Oasis",
    themeKey: "courtyard",
    objective: "Activate both Archimedes Screws (1 & 2) to lift spring water to the Obelisk!",
    secondaryObjective: { type: "reserve", minReserve: 18, label: "Preserve ≥ 18% Spring Reserve" },
    hint: "Turn on Screw 1 to fill the middle reservoir, then turn on Screw 2 to channel water into the Obelisk Well.",
    evaporationRate: 1.2,
    platforms: [
      { x: 24, y: 458, w: 912, h: 82, style: "floor" },
      { x: 255, y: 315, w: 225, h: 32, style: "ledge" },
      { x: 500, y: 215, w: 365, h: 32, style: "ledge" },
      { x: 100, y: 140, w: 34, h: 318, style: "pillar" },
      { x: 865, y: 120, w: 38, h: 338, style: "pillar" },
    ],
    braziers: [
      { x: 117, y: 134 },
      { x: 884, y: 114 },
    ],
    basins: [
      { id: "spring", x: 55, y: 380, w: 185, h: 78, level: 100, capacity: 100, isSource: true },
      { id: "mid_pool", x: 295, y: 256, w: 145, h: 59, level: 0, capacity: 60 },
      { id: "ob1_basin", x: 660, y: 380, w: 170, h: 78, level: 0, capacity: 70, isTarget: true },
    ],
    pumps: [
      {
        id: "p1",
        key: "1",
        x1: 205,
        y1: 418,
        x2: 295,
        y2: 254,
        fromBasin: "spring",
        toChannel: "ch1",
        rate: 18,
        active: false,
      },
      {
        id: "p2",
        key: "2",
        x1: 415,
        y1: 282,
        x2: 520,
        y2: 194,
        fromBasin: "mid_pool",
        toChannel: "ch2",
        rate: 18,
        active: false,
      },
    ],
    diverters: [],
    secretRunes: [
      {
        id: "sr_oasis",
        x: 117,
        y: 230,
        glyph: "𓏤",
        relicId: "tablet",
        rewardReserve: 10,
        discoveryText: "✦ Hidden Inscription Found: Tablet of Archimedes (+10% Spring Reserve!)",
        unlocked: false,
      },
    ],
    channels: [
      {
        id: "ch1",
        points: [
          { x: 295, y: 254 },
          { x: 368, y: 254 },
          { x: 368, y: 262 },
        ],
        toBasin: "mid_pool",
        flow: 0,
      },
      {
        id: "ch2",
        points: [
          { x: 520, y: 194 },
          { x: 745, y: 194 },
          { x: 745, y: 384 },
        ],
        toBasin: "ob1_basin",
        flow: 0,
      },
    ],
    obelisks: [
      { id: "ob1", x: 745, y: 380, width: 56, height: 192, basinId: "ob1_basin", symbols: ["☥", "☀", "𓂀", "◈", "△"] },
    ],
  },
  {
    id: 1,
    numeral: "II",
    name: "Golden Aqueducts",
    themeKey: "twinObelisks",
    objective: "Route water away from the Sand Pit, open Timed Gate G1, & fill both Obelisks!",
    secondaryObjective: { type: "no_waste", label: "Avoid wasting water in the Sand Pit" },
    hint: "Use Screws 1 & 3 to fill the mid-pool, switch Diverter 1 to AQUEDUCT, open Timed Gate G1 with S1, then toggle LEFT/RIGHT!",
    evaporationRate: 1.25,
    platforms: [
      { x: 20, y: 468, w: 920, h: 72, style: "floor" },
      { x: 215, y: 325, w: 215, h: 30, style: "ledge" },
      { x: 430, y: 195, w: 460, h: 30, style: "ledge" },
      { x: 40, y: 130, w: 32, h: 338, style: "pillar" },
      { x: 885, y: 120, w: 32, h: 348, style: "pillar" },
    ],
    braziers: [
      { x: 56, y: 124 },
      { x: 901, y: 114 },
    ],
    basins: [
      { id: "spring", x: 75, y: 390, w: 155, h: 78, level: 100, capacity: 100, isSource: true },
      { id: "mid_pool", x: 265, y: 268, w: 135, h: 57, level: 0, capacity: 75 },
      { id: "sand_pit", x: 425, y: 410, w: 95, h: 58, level: 0, capacity: 999, isOverflow: true },
      { id: "ob1_basin", x: 545, y: 390, w: 135, h: 78, level: 0, capacity: 36, isTarget: true },
      { id: "ob2_basin", x: 735, y: 390, w: 135, h: 78, level: 0, capacity: 36, isTarget: true },
    ],
    pumps: [
      {
        id: "p1",
        key: "1",
        x1: 195,
        y1: 426,
        x2: 265,
        y2: 262,
        fromBasin: "spring",
        toChannel: "ch_1",
        rate: 17,
        active: false,
      },
      {
        id: "p2",
        key: "2",
        x1: 375,
        y1: 292,
        x2: 455,
        y2: 174,
        fromBasin: "mid_pool",
        toChannel: "ch_2",
        rate: 19,
        active: false,
      },
      {
        id: "p3",
        key: "3",
        x1: 150,
        y1: 422,
        x2: 235,
        y2: 262,
        fromBasin: "spring",
        toChannel: "ch_1b",
        rate: 13,
        active: false,
      },
    ],
    diverters: [
      { id: "div1", x: 490, y: 152, state: 0, labels: ["PIT", "AQUEDUCT"] },
      { id: "div2", x: 615, y: 152, state: 0, labels: ["LEFT", "RIGHT"] },
    ],
    switches: [
      { id: "sw1", x: 555, y: 132, usesLeft: 5, active: false, targetId: "g1", label: "S1" },
    ],
    gates: [
      { id: "g1", x: 555, y: 174, open: false, timed: true, duration: 13, timer: 0, manual: false, label: "G1" },
    ],
    secretRunes: [
      {
        id: "sr_aqueduct",
        x: 901,
        y: 255,
        glyph: "◈",
        relicId: "scarab",
        rewardReserve: 10,
        discoveryText: "✦ Concealed Treasure Chamber: Golden Scarab Coffer (+10% Spring Reserve!)",
        unlocked: false,
      },
    ],
    channels: [
      {
        id: "ch_1",
        points: [
          { x: 265, y: 262 },
          { x: 332, y: 262 },
          { x: 332, y: 274 },
        ],
        toBasin: "mid_pool",
        flow: 0,
      },
      {
        id: "ch_1b",
        points: [
          { x: 235, y: 262 },
          { x: 318, y: 262 },
          { x: 318, y: 274 },
        ],
        toBasin: "mid_pool",
        flow: 0,
      },
      {
        id: "ch_2",
        points: [
          { x: 455, y: 174 },
          { x: 490, y: 174 },
        ],
        toDiverter: "div1",
        flow: 0,
      },
      {
        id: "ch_pit",
        fromDiverter: "div1",
        diverterState: 0,
        points: [
          { x: 490, y: 174 },
          { x: 472, y: 414 },
        ],
        toBasin: "sand_pit",
        flow: 0,
      },
      {
        id: "ch_main",
        fromDiverter: "div1",
        diverterState: 1,
        gateId: "g1",
        points: [
          { x: 490, y: 174 },
          { x: 615, y: 174 },
        ],
        toDiverter: "div2",
        flow: 0,
      },
      {
        id: "ch_left",
        fromDiverter: "div2",
        diverterState: 0,
        points: [
          { x: 615, y: 174 },
          { x: 615, y: 394 },
        ],
        toBasin: "ob1_basin",
        flow: 0,
      },
      {
        id: "ch_right",
        fromDiverter: "div2",
        diverterState: 1,
        points: [
          { x: 615, y: 174 },
          { x: 802, y: 174 },
          { x: 802, y: 394 },
        ],
        toBasin: "ob2_basin",
        flow: 0,
      },
    ],
    obelisks: [
      { id: "ob1", x: 615, y: 390, width: 46, height: 172, basinId: "ob1_basin", symbols: ["☥", "◈", "☀", "△"] },
      { id: "ob2", x: 802, y: 390, width: 46, height: 172, basinId: "ob2_basin", symbols: ["𓂀", "◈", "☀", "☥"] },
    ],
  },
  {
    id: 2,
    numeral: "III",
    name: "The Guardian Citadel",
    themeKey: "aqueduct",
    objective: "Time all 4 Screws around the Guardian Sentry, trigger both Pressure Plates, & open Timed Gate G3!",
    secondaryObjective: { type: "reserve", minReserve: 20, label: "Preserve ≥ 20% Spring Reserve" },
    hint: "Fill West & East mid-pools with Screws 1 & 3 to trigger Plates P1 & P2, open Timed Gate G3 with S1, then run Screws 2 & 4 when the Guardian passes!",
    evaporationRate: 1.15,
    platforms: [
      { x: 20, y: 468, w: 920, h: 72, style: "floor" },
      { x: 225, y: 325, w: 335, h: 30, style: "ledge" },
      { x: 410, y: 185, w: 485, h: 30, style: "ledge" },
      { x: 36, y: 120, w: 34, h: 348, style: "pillar" },
      { x: 900, y: 115, w: 34, h: 353, style: "pillar" },
    ],
    braziers: [
      { x: 53, y: 114 },
      { x: 917, y: 109 },
    ],
    basins: [
      { id: "spring", x: 55, y: 390, w: 145, h: 78, level: 100, capacity: 100, isSource: true },
      { id: "mid_left", x: 245, y: 270, w: 125, h: 55, level: 0, capacity: 65 },
      { id: "mid_right", x: 410, y: 270, w: 125, h: 55, level: 0, capacity: 65 },
      { id: "ob1_basin", x: 585, y: 390, w: 135, h: 78, level: 0, capacity: 35, isTarget: true },
      { id: "ob2_basin", x: 765, y: 390, w: 135, h: 78, level: 0, capacity: 35, isTarget: true },
    ],
    pumps: [
      {
        id: "p1",
        key: "1",
        x1: 170,
        y1: 424,
        x2: 245,
        y2: 258,
        fromBasin: "spring",
        toChannel: "ch_mid_l",
        rate: 18,
        active: false,
      },
      {
        id: "p2",
        key: "2",
        x1: 350,
        y1: 292,
        x2: 430,
        y2: 168,
        fromBasin: "mid_left",
        toChannel: "ch_ob1",
        rate: 19,
        active: false,
      },
      {
        id: "p3",
        key: "3",
        x1: 125,
        y1: 418,
        x2: 395,
        y2: 258,
        fromBasin: "spring",
        toChannel: "ch_mid_r",
        rate: 17,
        active: false,
      },
      {
        id: "p4",
        key: "4",
        x1: 515,
        y1: 292,
        x2: 595,
        y2: 168,
        fromBasin: "mid_right",
        toChannel: "ch_ob2",
        rate: 19,
        active: false,
      },
    ],
    diverters: [],
    pressurePlates: [
      { id: "pp1", x: 305, y: 264, basinId: "mid_left", threshold: 0.25, targetId: "g1", active: false, label: "P1" },
      { id: "pp2", x: 472, y: 264, basinId: "mid_right", threshold: 0.25, targetId: "g2", active: false, label: "P2" },
    ],
    switches: [
      { id: "sw1", x: 740, y: 132, usesLeft: 5, active: false, targetId: "g3", label: "S1" },
    ],
    gates: [
      { id: "g1", x: 520, y: 168, open: false, timed: false, manual: false, label: "G1" },
      { id: "g2", x: 675, y: 168, open: false, timed: false, manual: false, label: "G2" },
      { id: "g3", x: 740, y: 168, open: false, timed: true, duration: 15, timer: 0, manual: false, label: "G3" },
    ],
    sentries: [
      { id: "s1", x1: 315, x2: 610, x: 340, y: 230, speed: 52, dir: 1, radius: 34, label: "GUARDIAN" },
    ],
    secretRunes: [
      {
        id: "sr_citadel",
        x: 53,
        y: 265,
        glyph: "𓂀",
        relicId: "crest",
        rewardReserve: 10,
        discoveryText: "✦ Hidden Guardian Relic: Anubis Sentinel Crest (+10% Spring Reserve!)",
        unlocked: false,
      },
    ],
    channels: [
      {
        id: "ch_mid_l",
        points: [
          { x: 245, y: 258 },
          { x: 305, y: 258 },
          { x: 305, y: 274 },
        ],
        toBasin: "mid_left",
        flow: 0,
      },
      {
        id: "ch_mid_r",
        points: [
          { x: 395, y: 258 },
          { x: 472, y: 258 },
          { x: 472, y: 274 },
        ],
        toBasin: "mid_right",
        flow: 0,
      },
      {
        id: "ch_ob1",
        gateId: "g1",
        points: [
          { x: 430, y: 168 },
          { x: 652, y: 168 },
          { x: 652, y: 394 },
        ],
        toBasin: "ob1_basin",
        flow: 0,
      },
      {
        id: "ch_ob2",
        gateId: "g2",
        points: [
          { x: 595, y: 168 },
          { x: 740, y: 168 },
        ],
        toBasin: null,
        toChannel: "ch_ob2_end",
        flow: 0,
      },
      {
        id: "ch_ob2_end",
        gateId: "g3",
        points: [
          { x: 740, y: 168 },
          { x: 832, y: 168 },
          { x: 832, y: 394 },
        ],
        toBasin: "ob2_basin",
        flow: 0,
      },
    ],
    obelisks: [
      { id: "ob1", x: 652, y: 390, width: 46, height: 174, basinId: "ob1_basin", symbols: ["☥", "☀", "◈", "△"] },
      { id: "ob2", x: 832, y: 390, width: 46, height: 174, basinId: "ob2_basin", symbols: ["𓂀", "☀", "◈", "☥"] },
    ],
  },
  {
    id: 3,
    numeral: "IV",
    name: "The Shattered Labyrinth",
    themeKey: "sanctum",
    objective: "Stage 1: Fill West Obelisk to trigger Plate P1 & connect the East Bridge. Stage 2: Fill East Obelisk!",
    secondaryObjective: { type: "secret_rune", label: "Unlock the Hidden Secret Aquifer Rune" },
    hint: "Clear the Sand pile, use Screws 1 & 3, open Timed Gate G1 with S1, and fill West Obelisk (45%+) to lower the East Rotating Bridge for Screws 4 & 5!",
    evaporationRate: 1.15,
    platforms: [
      { x: 20, y: 472, w: 920, h: 68, style: "floor" },
      { x: 195, y: 325, w: 225, h: 30, style: "ledge" },
      { x: 645, y: 325, w: 215, h: 30, style: "ledge" },
      { x: 375, y: 192, w: 320, h: 28, style: "ledge" },
      { x: 900, y: 110, w: 34, h: 362, style: "pillar" },
    ],
    braziers: [
      { x: 917, y: 104 },
      { x: 210, y: 319 },
    ],
    basins: [
      { id: "spring_west", x: 40, y: 394, w: 135, h: 78, level: 65, capacity: 65, isSource: true },
      { id: "mid_hub", x: 235, y: 268, w: 130, h: 57, level: 0, capacity: 75, leakRate: 0.2 },
      { id: "ob1_basin", x: 410, y: 394, w: 135, h: 78, level: 0, capacity: 38, isTarget: true },
      { id: "ob2_basin", x: 595, y: 394, w: 135, h: 78, level: 0, capacity: 38, isTarget: true },
      { id: "east_hub", x: 690, y: 268, w: 115, h: 57, level: 0, capacity: 65 },
      { id: "spring_east", x: 805, y: 394, w: 120, h: 78, level: 55, capacity: 55, isSource: true },
    ],
    pumps: [
      {
        id: "p1",
        key: "1",
        x1: 150,
        y1: 428,
        x2: 225,
        y2: 258,
        fromBasin: "spring_west",
        toChannel: "ch_w1",
        rate: 18,
        active: false,
      },
      {
        id: "p2",
        key: "2",
        x1: 345,
        y1: 292,
        x2: 400,
        y2: 170,
        fromBasin: "mid_hub",
        toChannel: "ch_w2",
        rate: 19,
        active: false,
      },
      {
        id: "p3",
        key: "3",
        x1: 110,
        y1: 424,
        x2: 205,
        y2: 258,
        fromBasin: "spring_west",
        toChannel: "ch_w1b",
        rate: 14,
        active: false,
      },
      {
        id: "p4",
        key: "4",
        x1: 825,
        y1: 426,
        x2: 785,
        y2: 258,
        fromBasin: "spring_east",
        toChannel: "ch_e1",
        rate: 18,
        active: false,
      },
      {
        id: "p5",
        key: "5",
        x1: 710,
        y1: 292,
        x2: 675,
        y2: 170,
        fromBasin: "east_hub",
        toChannel: "ch_e2",
        rate: 19,
        active: false,
      },
    ],
    diverters: [],
    sandBlockages: [
      { id: "sb1", x: 262, y: 256, hp: 2, cleared: false },
    ],
    switches: [
      { id: "sw1", x: 435, y: 132, usesLeft: 4, active: false, targetId: "g1", label: "S1" },
    ],
    gates: [
      { id: "g1", x: 435, y: 170, open: false, timed: true, duration: 15, timer: 0, manual: false, label: "G1" },
    ],
    movingPlatforms: [
      { id: "mp1", x1: 460, y1: 170, x2: 505, y2: 170, x: 482, y: 170, w: 62, h: 16, speed: 1.0, targetT: 0.5, tolerance: 0.48, aligned: true },
    ],
    pressurePlates: [
      { id: "pp1", x: 478, y: 390, basinId: "ob1_basin", threshold: 0.45, targetId: "rb1", active: false, label: "P1" },
    ],
    rotatingBridges: [
      { id: "rb1", x: 585, y: 170, length: 82, angle: -0.65, connected: false, label: "Bridge" },
    ],
    windZones: [
      { id: "wz1", x: 560, y: 170, w: 80, strength: 0.5, freq: 1.5, penalty: 0.2 },
    ],
    secretRunes: [
      {
        id: "sr1",
        x: 917,
        y: 250,
        glyph: "◈",
        channelId: "ch_secret",
        relicId: "chalice",
        discoveryText: "✦ Secret Water Chamber & Relic: Subterranean Lotus Chalice!",
        unlocked: false,
      },
    ],
    channels: [
      {
        id: "ch_w1",
        blockageId: "sb1",
        points: [
          { x: 225, y: 258 },
          { x: 300, y: 258 },
          { x: 300, y: 274 },
        ],
        toBasin: "mid_hub",
        flow: 0,
      },
      {
        id: "ch_w1b",
        points: [
          { x: 205, y: 258 },
          { x: 290, y: 258 },
          { x: 290, y: 274 },
        ],
        toBasin: "mid_hub",
        flow: 0,
      },
      {
        id: "ch_w2",
        gateId: "g1",
        movingPlatformId: "mp1",
        points: [
          { x: 400, y: 170 },
          { x: 478, y: 170 },
          { x: 478, y: 398 },
        ],
        toBasin: "ob1_basin",
        flow: 0,
      },
      {
        id: "ch_e1",
        points: [
          { x: 785, y: 258 },
          { x: 745, y: 258 },
          { x: 745, y: 274 },
        ],
        toBasin: "east_hub",
        flow: 0,
      },
      {
        id: "ch_e2",
        bridgeId: "rb1",
        windZoneId: "wz1",
        points: [
          { x: 675, y: 170 },
          { x: 662, y: 170 },
          { x: 662, y: 398 },
        ],
        toBasin: "ob2_basin",
        flow: 0,
      },
      {
        id: "ch_secret",
        hidden: true,
        fromBasin: "spring_east",
        gravityRate: 7,
        points: [
          { x: 805, y: 445 },
          { x: 662, y: 445 },
        ],
        toBasin: "ob2_basin",
        flow: 0,
      },
    ],
    obelisks: [
      { id: "ob1", x: 478, y: 394, width: 46, height: 170, basinId: "ob1_basin", symbols: ["☥", "☀", "◈", "△"] },
      { id: "ob2", x: 662, y: 394, width: 46, height: 170, basinId: "ob2_basin", symbols: ["𓂀", "☀", "◈", "☥"] },
    ],
  },
  {
    id: 4,
    numeral: "V",
    name: "The Eternal Obelisk",
    themeKey: "celestialOasis",
    objective: "Master 6 Screws, timed Gate G1, the Guardian, & awaken Solar, Lunar, and Eternal Obelisks!",
    secondaryObjective: { type: "reserve", minReserve: 15, label: "Preserve ≥ 15% Spring Reserve" },
    hint: "Clear Sand, fill West Hub (1 & 3), open G1 with S1, fill Solar Obelisk (45%+) to unlock Eternal Gate G2 & East Bridge, then switch Diverter to ETERNAL and run 4, 5 & 6!",
    evaporationRate: 1.1,
    platforms: [
      { x: 20, y: 472, w: 920, h: 68, style: "floor" },
      { x: 185, y: 325, w: 195, h: 30, style: "ledge" },
      { x: 645, y: 325, w: 205, h: 30, style: "ledge" },
      { x: 355, y: 188, w: 335, h: 28, style: "ledge" },
      { x: 36, y: 115, w: 32, h: 357, style: "pillar" },
      { x: 895, y: 115, w: 32, h: 357, style: "pillar" },
    ],
    braziers: [
      { x: 52, y: 109 },
      { x: 911, y: 109 },
    ],
    basins: [
      { id: "spring_west", x: 35, y: 394, w: 130, h: 78, level: 95, capacity: 95, isSource: true },
      { id: "west_hub", x: 220, y: 268, w: 120, h: 57, level: 0, capacity: 75 },
      { id: "ob1_basin", x: 365, y: 394, w: 115, h: 78, level: 0, capacity: 32, isTarget: true },
      { id: "eternal_basin", x: 500, y: 394, w: 120, h: 78, level: 0, capacity: 32, isTarget: true },
      { id: "ob2_basin", x: 640, y: 394, w: 115, h: 78, level: 0, capacity: 32, isTarget: true },
      { id: "east_hub", x: 695, y: 268, w: 115, h: 57, level: 0, capacity: 70 },
      { id: "spring_east", x: 805, y: 394, w: 120, h: 78, level: 65, capacity: 65, isSource: true },
    ],
    pumps: [
      {
        id: "p1",
        key: "1",
        x1: 145,
        y1: 426,
        x2: 215,
        y2: 256,
        fromBasin: "spring_west",
        toChannel: "ch_w1",
        rate: 18,
        active: false,
      },
      {
        id: "p2",
        key: "2",
        x1: 325,
        y1: 292,
        x2: 375,
        y2: 168,
        fromBasin: "west_hub",
        toChannel: "ch_w2",
        rate: 19,
        active: false,
      },
      {
        id: "p3",
        key: "3",
        x1: 105,
        y1: 422,
        x2: 195,
        y2: 256,
        fromBasin: "spring_west",
        toChannel: "ch_w1b",
        rate: 14,
        active: false,
      },
      {
        id: "p4",
        key: "4",
        x1: 825,
        y1: 426,
        x2: 785,
        y2: 256,
        fromBasin: "spring_east",
        toChannel: "ch_e1",
        rate: 18,
        active: false,
      },
      {
        id: "p5",
        key: "5",
        x1: 715,
        y1: 292,
        x2: 675,
        y2: 168,
        fromBasin: "east_hub",
        toChannel: "ch_e2",
        rate: 19,
        active: false,
      },
      {
        id: "p6",
        key: "6",
        x1: 865,
        y1: 422,
        x2: 815,
        y2: 256,
        fromBasin: "spring_east",
        toChannel: "ch_e1b",
        rate: 14,
        active: false,
      },
    ],
    diverters: [
      { id: "div1", x: 465, y: 148, state: 0, labels: ["SOLAR", "ETERNAL"] },
    ],
    sandBlockages: [
      { id: "sb1", x: 250, y: 256, hp: 2, cleared: false },
    ],
    switches: [
      { id: "sw1", x: 405, y: 128, usesLeft: 5, active: false, targetId: "g1", label: "S1" },
    ],
    gates: [
      { id: "g1", x: 405, y: 168, open: false, timed: true, duration: 16, timer: 0, manual: false, label: "G1" },
      { id: "g2", x: 525, y: 168, open: false, timed: false, manual: false, label: "G2" },
    ],
    movingPlatforms: [
      { id: "mp1", x1: 425, y1: 168, x2: 450, y2: 168, x: 438, y: 168, w: 54, h: 16, speed: 1.0, targetT: 0.5, tolerance: 0.48, aligned: true },
    ],
    pressurePlates: [
      { id: "pp1", x: 422, y: 390, basinId: "ob1_basin", threshold: 0.45, targetId: "g2", active: false, label: "P1" },
      { id: "pp2", x: 560, y: 390, basinId: "eternal_basin", threshold: 0.45, targetId: "rb1", active: false, label: "P2" },
    ],
    rotatingBridges: [
      { id: "rb1", x: 590, y: 168, length: 82, angle: -0.65, connected: false, label: "Bridge" },
    ],
    windZones: [
      { id: "wz1", x: 605, y: 168, w: 80, strength: 0.5, freq: 1.5, penalty: 0.2 },
    ],
    sentries: [
      { id: "s1", x1: 310, x2: 730, x: 520, y: 228, speed: 50, dir: 1, radius: 32, label: "GUARDIAN" },
    ],
    secretRunes: [
      {
        id: "sr_eternal",
        x: 52,
        y: 245,
        glyph: "✦",
        relicId: "sundisc",
        rewardReserve: 12,
        discoveryText: "✦ Celestial Artifact Awakened: Astral Sun-Disc (+12% Spring Reserve!)",
        unlocked: false,
      },
    ],
    channels: [
      {
        id: "ch_w1",
        blockageId: "sb1",
        points: [
          { x: 215, y: 256 },
          { x: 280, y: 256 },
          { x: 280, y: 274 },
        ],
        toBasin: "west_hub",
        flow: 0,
      },
      {
        id: "ch_w1b",
        points: [
          { x: 195, y: 256 },
          { x: 268, y: 256 },
          { x: 268, y: 274 },
        ],
        toBasin: "west_hub",
        flow: 0,
      },
      {
        id: "ch_w2",
        gateId: "g1",
        movingPlatformId: "mp1",
        points: [
          { x: 375, y: 168 },
          { x: 465, y: 168 },
        ],
        toDiverter: "div1",
        flow: 0,
      },
      {
        id: "ch_solar",
        fromDiverter: "div1",
        diverterState: 0,
        points: [
          { x: 465, y: 168 },
          { x: 422, y: 168 },
          { x: 422, y: 398 },
        ],
        toBasin: "ob1_basin",
        flow: 0,
      },
      {
        id: "ch_eternal",
        fromDiverter: "div1",
        diverterState: 1,
        gateId: "g2",
        points: [
          { x: 465, y: 168 },
          { x: 560, y: 168 },
          { x: 560, y: 398 },
        ],
        toBasin: "eternal_basin",
        flow: 0,
      },
      {
        id: "ch_e1",
        points: [
          { x: 785, y: 256 },
          { x: 750, y: 256 },
          { x: 750, y: 274 },
        ],
        toBasin: "east_hub",
        flow: 0,
      },
      {
        id: "ch_e1b",
        points: [
          { x: 815, y: 256 },
          { x: 762, y: 256 },
          { x: 762, y: 274 },
        ],
        toBasin: "east_hub",
        flow: 0,
      },
      {
        id: "ch_e2",
        bridgeId: "rb1",
        windZoneId: "wz1",
        points: [
          { x: 675, y: 168 },
          { x: 698, y: 168 },
          { x: 698, y: 398 },
        ],
        toBasin: "ob2_basin",
        flow: 0,
      },
    ],
    obelisks: [
      { id: "ob1", x: 422, y: 394, width: 42, height: 156, basinId: "ob1_basin", symbols: ["☀", "☥", "◈", "△"] },
      { id: "ob_eternal", x: 560, y: 394, width: 54, height: 196, basinId: "eternal_basin", symbols: ["☥", "☀", "𓂀", "◈", "✦"] },
      { id: "ob2", x: 698, y: 394, width: 42, height: 156, basinId: "ob2_basin", symbols: ["𓂀", "◈", "☥", "✦"] },
    ],
  },
  {
    id: 5,
    numeral: "DEMO",
    name: "Mechanism Sanctuary",
    themeKey: "celestialOasis",
    objective: "Clear the Sand, rotate the Channel, fill the Reservoir to 35% for the Pressure Plate, & open Gate G1!",
    hint: "Clear the sand pile first, pump into the mid-pool to trigger the Pressure Plate (lowering the bridge), then open Gate G1 with Switch S1.",
    evaporationRate: 1.1,
    platforms: [
      { x: 20, y: 470, w: 920, h: 70, style: "floor" },
      { x: 210, y: 325, w: 220, h: 30, style: "ledge" },
      { x: 480, y: 205, w: 400, h: 30, style: "ledge" },
    ],
    braziers: [
      { x: 55, y: 386 },
      { x: 880, y: 199 },
    ],
    basins: [
      { id: "spring", x: 55, y: 392, w: 150, h: 78, level: 100, capacity: 100, isSource: true },
      { id: "mid_pool", x: 265, y: 268, w: 135, h: 57, level: 0, capacity: 70, leakRate: 0.25 },
      { id: "sand_pit", x: 430, y: 410, w: 100, h: 60, level: 0, capacity: 999, isOverflow: true },
      { id: "ob1_basin", x: 705, y: 392, w: 165, h: 78, level: 0, capacity: 62, isTarget: true },
    ],
    pumps: [
      {
        id: "p1",
        key: "1",
        x1: 175,
        y1: 426,
        x2: 242,
        y2: 256,
        fromBasin: "spring",
        toChannel: "ch_1",
        rate: 19,
        active: false,
      },
      {
        id: "p2",
        key: "2",
        x1: 375,
        y1: 292,
        x2: 465,
        y2: 180,
        fromBasin: "mid_pool",
        toChannel: "ch_2",
        rate: 19,
        active: false,
      },
    ],
    diverters: [],
    rotators: [
      { id: "rot1", x: 242, y: 256, state: 0, states: 2, labels: ["POOL", "PIT"] },
    ],
    sandBlockages: [
      { id: "sb1", x: 285, y: 252, hp: 2, cleared: false },
    ],
    pressurePlates: [
      { id: "pp1", x: 332, y: 264, basinId: "mid_pool", threshold: 0.35, targetId: "rb1", active: false, label: "PLATE" },
    ],
    rotatingBridges: [
      { id: "rb1", x: 495, y: 180, length: 90, angle: -0.65, connected: false, label: "Bridge" },
    ],
    switches: [
      { id: "sw1", x: 630, y: 142, usesLeft: 3, active: false, targetId: "g1", label: "S1" },
    ],
    gates: [
      { id: "g1", x: 630, y: 180, open: false, timed: true, duration: 12, timer: 0, manual: false, label: "G1" },
    ],
    movingPlatforms: [
      { id: "mp1", x1: 685, y1: 180, x2: 745, y2: 180, x: 715, y: 180, w: 68, h: 16, speed: 1.1, targetT: 0.5, tolerance: 0.48, aligned: true },
    ],
    windZones: [
      { id: "wz1", x: 540, y: 180, w: 90, strength: 0.5, freq: 1.5, penalty: 0.2 },
    ],
    channels: [
      {
        id: "ch_1",
        rotatorId: "rot1",
        rotatorState: 0,
        blockageId: "sb1",
        points: [
          { x: 242, y: 256 },
          { x: 332, y: 256 },
          { x: 332, y: 272 },
        ],
        toBasin: "mid_pool",
        flow: 0,
      },
      {
        id: "ch_1_pit",
        rotatorId: "rot1",
        rotatorState: 1,
        points: [
          { x: 242, y: 256 },
          { x: 480, y: 256 },
          { x: 480, y: 414 },
        ],
        toBasin: "sand_pit",
        flow: 0,
      },
      {
        id: "ch_2",
        bridgeId: "rb1",
        gateId: "g1",
        movingPlatformId: "mp1",
        windZoneId: "wz1",
        points: [
          { x: 465, y: 180 },
          { x: 788, y: 180 },
          { x: 788, y: 396 },
        ],
        toBasin: "ob1_basin",
        flow: 0,
      },
    ],
    obelisks: [
      { id: "ob1", x: 788, y: 392, width: 54, height: 188, basinId: "ob1_basin", symbols: ["☥", "☀", "𓂀", "◈", "✦"] },
    ],
  },
];

/* =========================================================
   4. Game State, Cached Backdrop & Living World Pools
   ========================================================= */
const sound = new SoundEngine();

const SAVE_KEY = "obelisk_archimedes_save_v1";

const RELICS = [
  { id: "tablet", icon: "𓏤", name: "Tablet of Archimedes", chamber: "I. Forgotten Oasis", lore: "An inscribed sandstone tablet detailing the earliest helical water-lift ratios." },
  { id: "scarab", icon: "◈", name: "Golden Scarab Coffer", chamber: "II. Golden Aqueducts", lore: "A gilded royal chest hidden behind the eastern aqueduct colonnade." },
  { id: "crest", icon: "𓂀", name: "Anubis Sentinel Crest", chamber: "III. Guardian Citadel", lore: "A bronze medallion worn by the ancient automata that guard the cisterns." },
  { id: "chalice", icon: "☥", name: "Subterranean Lotus Chalice", chamber: "IV. Shattered Labyrinth", lore: "A turquoise-inlaid vessel recovered from the secret underground aquifer." },
  { id: "sundisc", icon: "✦", name: "Astral Sun-Disc Artifact", chamber: "V. Eternal Obelisk", lore: "A celestial astrolabe core resonating with the Eternal Obelisk." },
];

const ACHIEVEMENTS = [
  { id: "first_flow", icon: "💧", name: "First Flow", desc: "Complete Level 1: Forgotten Oasis." },
  { id: "master_aqueducts", icon: "🏛", name: "Master of Aqueducts", desc: "Complete Level 2: Golden Aqueducts." },
  { id: "guardian_strategist", icon: "🛡", name: "Guardian Strategist", desc: "Complete Level 3: Guardian Citadel." },
  { id: "labyrinth_explorer", icon: "🧭", name: "Labyrinth Explorer", desc: "Complete Level 4: Shattered Labyrinth." },
  { id: "eternal_architect", icon: "☀", name: "Eternal Architect", desc: "Complete Level 5: Eternal Obelisk." },
  { id: "secret_seeker", icon: "✦", name: "Secret Seeker", desc: "Discover all 5 hidden ancient relics." },
  { id: "bonus_master", icon: "★", name: "Perfectionist Engineer", desc: "Complete any optional bonus objective." },
];

const DIFFICULTIES = {
  explorer: { label: "EXPLORER", evapMult: 0.65, stuckThreshold: 8 },
  adventurer: { label: "ADVENTURER", evapMult: 1.0, stuckThreshold: 14 },
  master: { label: "MASTER", evapMult: 1.2, stuckThreshold: 22 },
};

const state = {
  mode: "intro",
  currentLevelIndex: 0,
  unlockedLevel: 0,
  level: null,
  time: 0,
  levelTime: 0,
  lastTimestamp: 0,
  hoverTarget: null,
  selectedId: null,
  starsEarned: Array(LEVELS.length).fill(0),
  collectedRelics: [],
  unlockedAchievements: [],
  bonusCompleted: Array(5).fill(false),
  bestRecords: {},
  difficulty: "adventurer",
  reducedMotion: false,
  activateAltKeys: false,
  tutorialActive: false,
  tutorialStep: 0,
  settingsReturnScreen: "screen-title",
  highParticles: true,
  dpr: 1,
  parallax: { x: 0, targetX: 0 },
  lastEtchedSteps: {},
  bgCache: null,
  bgCacheThemeKey: null,
  stars: [],
  clouds: [],
  birds: [],
  butterflies: [],
  magicMotes: [],
  waterParticles: [],
  etchParticles: [],
  clickRipples: [],
};

function initLivingWorld() {
  state.stars = Array.from({ length: 65 }, () => ({
    x: Math.random() * CANVAS_W,
    y: Math.random() * 210,
    r: 0.6 + Math.random() * 1.4,
    twinkleSpeed: 1.5 + Math.random() * 3.5,
    phase: Math.random() * Math.PI * 2,
  }));

  state.clouds = Array.from({ length: 7 }, (_, i) => ({
    x: (i / 7) * (CANVAS_W + 220) - 100,
    y: 48 + (i % 3) * 34 + Math.random() * 14,
    w: 120 + Math.random() * 90,
    h: 26 + Math.random() * 16,
    speed: 4 + Math.random() * 6,
  }));

  state.birds = Array.from({ length: 6 }, (_, i) => ({
    x: Math.random() * CANVAS_W,
    y: 85 + (i % 3) * 32 + Math.random() * 20,
    speed: 22 + Math.random() * 16,
    flapOffset: Math.random() * Math.PI * 2,
    scale: 0.65 + Math.random() * 0.45,
  }));

  state.butterflies = Array.from({ length: 7 }, () => ({
    baseX: 100 + Math.random() * (CANVAS_W - 200),
    baseY: 320 + Math.random() * 100,
    x: 0,
    y: 0,
    phase: Math.random() * Math.PI * 2,
    color: Math.random() > 0.5 ? "#ffd76b" : "#69f5ff",
  }));

  state.magicMotes = Array.from({ length: 48 }, () => ({
    x: Math.random() * CANVAS_W,
    y: Math.random() * CANVAS_H,
    r: 0.9 + Math.random() * 2.1,
    vx: 6 + Math.random() * 14,
    vy: -4 - Math.random() * 10,
    phase: Math.random() * Math.PI * 2,
    isTurquoise: Math.random() > 0.62,
  }));
}

function spawnWaterSplash(x, y, count = 2) {
  if (state.waterParticles.length > 160) return;
  for (let i = 0; i < count; i++) {
    state.waterParticles.push({
      x: x + (Math.random() - 0.5) * 16,
      y,
      vx: (Math.random() - 0.5) * 48,
      vy: -28 - Math.random() * 48,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      r: 1.5 + Math.random() * 2.3,
    });
  }
}

function spawnEtchSparkle(x, y) {
  if (state.etchParticles.length > 100) return;
  state.etchParticles.push({
    x: x + (Math.random() - 0.5) * 34,
    y,
    vx: (Math.random() - 0.5) * 20,
    vy: -22 - Math.random() * 30,
    life: 0.9 + Math.random() * 0.6,
    maxLife: 1.5,
    r: 1.5 + Math.random() * 2.2,
    color: Math.random() > 0.35 ? "#5cf2ff" : "#ffe07d",
  });
}

/* =========================================================
   5. Offscreen-Cached Grand Kingdom Backdrop
   ========================================================= */
function buildStaticKingdomCache(themeKey) {
  if (state.bgCache && state.bgCacheThemeKey === themeKey) {
    return state.bgCache;
  }

  const theme = THEMES[themeKey];
  const off = document.createElement("canvas");
  off.width = CANVAS_W;
  off.height = CANVAS_H;
  const ctx = off.getContext("2d");

  // 1. Far Misty Mountain Range
  ctx.fillStyle = theme.mountainFar;
  ctx.beginPath();
  ctx.moveTo(0, 320);
  const farPeaks = [
    [70, 232], [155, 272], [250, 212], [355, 265], [460, 224],
    [575, 275], [685, 215], [790, 262], [895, 222], [960, 268],
  ];
  farPeaks.forEach(([px, py]) => ctx.lineTo(px, py));
  ctx.lineTo(CANVAS_W, CANVAS_H);
  ctx.lineTo(0, CANVAS_H);
  ctx.closePath();
  ctx.fill();

  // Atmospheric mist band over far mountains
  const mistGrad1 = ctx.createLinearGradient(0, 210, 0, 330);
  mistGrad1.addColorStop(0, "rgba(255,255,255,0)");
  mistGrad1.addColorStop(1, theme.mistColor);
  ctx.fillStyle = mistGrad1;
  ctx.fillRect(0, 210, CANVAS_W, 120);

  // 2. Distant Grand Pyramids with Golden Capstones
  drawDetailedPyramid(ctx, 160, 315, 210, 138, theme);
  drawDetailedPyramid(ctx, 325, 322, 135, 90, theme);
  drawDetailedPyramid(ctx, 815, 318, 175, 114, theme);

  // 3. Enormous Fantasy Ancient Kingdom Citadel (Palaces, Domes, Towers, Gates)
  drawPalaceComplex(ctx, theme);

  // 4. Midground Mountain & Oasis Terraces
  ctx.fillStyle = theme.mountainNear;
  ctx.beginPath();
  ctx.moveTo(0, 360);
  ctx.quadraticCurveTo(180, 315, 380, 355);
  ctx.quadraticCurveTo(600, 390, 770, 342);
  ctx.quadraticCurveTo(880, 320, CANVAS_W, 350);
  ctx.lineTo(CANVAS_W, CANVAS_H);
  ctx.lineTo(0, CANVAS_H);
  ctx.closePath();
  ctx.fill();

  // 5. Lush Oasis Garden Banks
  const gardenGrad = ctx.createLinearGradient(0, 345, 0, 440);
  gardenGrad.addColorStop(0, theme.foliageLight);
  gardenGrad.addColorStop(1, theme.foliageDark);
  ctx.fillStyle = gardenGrad;
  ctx.beginPath();
  ctx.moveTo(0, 382);
  ctx.quadraticCurveTo(170, 352, 340, 382);
  ctx.quadraticCurveTo(540, 345, 740, 380);
  ctx.quadraticCurveTo(860, 355, CANVAS_W, 376);
  ctx.lineTo(CANVAS_W, CANVAS_H);
  ctx.lineTo(0, CANVAS_H);
  ctx.closePath();
  ctx.fill();

  // 6. Ancient Stone Bridge spanning the Oasis River
  drawAncientBridge(ctx, 385, 370, 195, theme);

  // 7. Guardian Statues flanking the Temple Entrance
  drawGuardianStatue(ctx, 92, 378, 1, theme);
  drawGuardianStatue(ctx, 868, 376, -1, theme);

  state.bgCache = off;
  state.bgCacheThemeKey = themeKey;
  return off;
}

function drawDetailedPyramid(ctx, cx, baseY, width, height, theme) {
  const apexY = baseY - height;
  const leftX = cx - width / 2;
  const rightX = cx + width / 2;
  const ridgeX = cx + width * 0.1;

  ctx.fillStyle = theme.pyramidLight;
  ctx.beginPath();
  ctx.moveTo(cx, apexY);
  ctx.lineTo(rightX, baseY);
  ctx.lineTo(ridgeX, baseY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = theme.pyramidDark;
  ctx.beginPath();
  ctx.moveTo(cx, apexY);
  ctx.lineTo(ridgeX, baseY);
  ctx.lineTo(leftX, baseY);
  ctx.closePath();
  ctx.fill();

  // Golden Capstone
  const capH = height * 0.15;
  ctx.fillStyle = theme.accentGold;
  ctx.beginPath();
  ctx.moveTo(cx, apexY);
  ctx.lineTo(cx + (width * 0.08), apexY + capH);
  ctx.lineTo(cx - (width * 0.06), apexY + capH);
  ctx.closePath();
  ctx.fill();
}

function drawPalaceComplex(ctx, theme) {
  // Left Grand Temple Palace with Dome & Towers
  drawPalaceTower(ctx, 410, 212, 34, 130, theme);
  drawPalaceTower(ctx, 565, 206, 36, 136, theme);

  // Central Palace Hall & Golden Dome
  ctx.fillStyle = theme.palaceMid;
  ctx.fillRect(435, 242, 140, 105);
  ctx.fillStyle = theme.palaceLight;
  ctx.fillRect(440, 242, 65, 105);

  // Golden Dome
  ctx.fillStyle = theme.accentGold;
  ctx.beginPath();
  ctx.arc(505, 242, 38, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = "#fff2c2";
  ctx.beginPath();
  ctx.arc(496, 230, 12, Math.PI, 0);
  ctx.fill();

  // Spire finial
  ctx.fillRect(503, 188, 4, 18);

  // Arched Colonnade Windows
  for (let wx = 452; wx <= 548; wx += 22) {
    ctx.fillStyle = theme.palaceDark;
    ctx.beginPath();
    ctx.roundRect(wx, 265, 12, 24, [6, 6, 0, 0]);
    ctx.fill();
    ctx.fillStyle = theme.windowGlow;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.roundRect(wx + 2, 267, 8, 20, [4, 4, 0, 0]);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Grand Staircase leading down to Oasis
  for (let s = 0; s < 6; s++) {
    ctx.fillStyle = s % 2 === 0 ? theme.palaceLight : theme.palaceMid;
    ctx.fillRect(465 - s * 5, 315 + s * 6, 80 + s * 10, 6);
  }

  // Right Monumental Pylon Gate & Distant Obelisks
  ctx.fillStyle = theme.palaceDark;
  ctx.fillRect(655, 232, 34, 115);
  ctx.fillRect(705, 232, 34, 115);
  ctx.fillStyle = theme.palaceLight;
  ctx.fillRect(650, 224, 94, 12);

  // Distant Palace Obelisks
  drawMiniObelisk(ctx, 638, 342, 16, 86, theme);
  drawMiniObelisk(ctx, 756, 342, 16, 86, theme);

  // Atmospheric Mist over Kingdom Base
  const mist = ctx.createLinearGradient(0, 285, 0, 360);
  mist.addColorStop(0, "rgba(255,255,255,0)");
  mist.addColorStop(1, theme.mistColor);
  ctx.fillStyle = mist;
  ctx.fillRect(380, 285, 420, 75);
}

function drawPalaceTower(ctx, x, y, w, h, theme) {
  ctx.fillStyle = theme.palaceDark;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = theme.palaceLight;
  ctx.fillRect(x, y, w * 0.45, h);

  // Ornate Crown
  ctx.fillStyle = theme.accentGold;
  ctx.fillRect(x - 3, y - 6, w + 6, 7);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y - 24);
  ctx.lineTo(x + w - 2, y - 6);
  ctx.lineTo(x + 2, y - 6);
  ctx.closePath();
  ctx.fill();

  // Glowing Tower Windows
  for (let wy = y + 20; wy < y + h - 30; wy += 28) {
    ctx.fillStyle = theme.windowGlow;
    ctx.beginPath();
    ctx.roundRect(x + w / 2 - 4, wy, 8, 14, [4, 4, 0, 0]);
    ctx.fill();
  }
}

function drawMiniObelisk(ctx, cx, baseY, w, h, theme) {
  ctx.fillStyle = theme.palaceMid;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, baseY);
  ctx.lineTo(cx - w * 0.3, baseY - h + 14);
  ctx.lineTo(cx, baseY - h);
  ctx.lineTo(cx + w * 0.3, baseY - h + 14);
  ctx.lineTo(cx + w / 2, baseY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = theme.accentGold;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.3, baseY - h + 14);
  ctx.lineTo(cx, baseY - h);
  ctx.lineTo(cx + w * 0.3, baseY - h + 14);
  ctx.closePath();
  ctx.fill();
}

function drawAncientBridge(ctx, x, y, w, theme) {
  ctx.fillStyle = theme.palaceMid;
  ctx.fillRect(x, y, w, 14);
  ctx.fillStyle = theme.accentGold;
  ctx.fillRect(x, y, w, 3);

  // Bridge Arches
  ctx.fillStyle = theme.palaceDark;
  for (let i = 0; i < 3; i++) {
    const ax = x + 16 + i * 58;
    ctx.fillRect(ax, y + 14, 14, 26);
  }
}

function drawGuardianStatue(ctx, x, y, dir, theme) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);

  // Pedestal
  ctx.fillStyle = theme.palaceDark;
  ctx.fillRect(-18, -14, 36, 14);
  ctx.fillStyle = theme.accentGold;
  ctx.fillRect(-20, -16, 40, 3);

  // Seated Pharaoh/Anubis Silhouette
  ctx.fillStyle = theme.palaceMid;
  ctx.fillRect(-12, -52, 22, 38);
  ctx.fillStyle = theme.palaceLight;
  ctx.beginPath();
  ctx.arc(0, -60, 10, 0, Math.PI * 2);
  ctx.fill();

  // Royal Crown / Ears
  ctx.fillStyle = theme.accentGold;
  ctx.beginPath();
  ctx.moveTo(-6, -68);
  ctx.lineTo(0, -82);
  ctx.lineTo(6, -68);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/* =========================================================
   6. Living World & Playable Scene Renderer
   ========================================================= */
function renderSky(ctx, theme) {
  window.WorldRenderer.renderSky(ctx, theme, state);
}

function renderDistantArchitecture(ctx, themeKey, theme) {
  window.WorldRenderer.renderDistantArchitecture(ctx, themeKey, theme, state);
}

function renderBackground(ctx, themeKey, theme) {
  renderSky(ctx, theme);
  renderDistantArchitecture(ctx, themeKey, theme);
}

function renderMidground(ctx, theme) {
  window.WorldRenderer.renderMidground(ctx, theme, state);
}

function renderForeground(ctx, lvl, theme) {
  if (!lvl) return;
  drawTemplePlatforms(ctx, lvl, theme);
  drawHangingVinesAndBraziers(ctx, lvl, theme);
}

function renderGameObjects(ctx, lvl, theme) {
  if (lvl) {
    drawChannels(ctx, lvl, theme);
    if (window.PuzzleEngine) {
      window.PuzzleEngine.renderMechanisms(ctx, lvl, theme, state.time);
    }
    drawBasins(ctx, lvl, theme);
    drawObelisks(ctx, lvl, theme);
    drawPumps(ctx, lvl, theme);
    drawDiverters(ctx, lvl, theme);
    drawSelectionHighlight(ctx, lvl);
    drawTutorialHighlight(ctx, lvl);
  }
  drawParticles(ctx);
  drawMagicalMotes(ctx);
}

function renderHUD() {
  if (state.mode === GAME_STATES.PLAYING) {
    updateHUD();
  }
}

function renderScene(ctx) {
  const lvl = state.level;
  const themeKey = lvl ? lvl.themeKey : "courtyard";
  const theme = THEMES[themeKey];

  renderBackground(ctx, themeKey, theme);
  renderMidground(ctx, theme);
  renderForeground(ctx, lvl, theme);
  renderGameObjects(ctx, lvl, theme);

  if (state.celebrationFlash > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 232, 148, ${state.celebrationFlash * 0.38})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }

  renderHUD();
}

function drawCinematicSky(ctx, theme) {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H * 0.78);
  skyGrad.addColorStop(0, theme.skyStops[0]);
  skyGrad.addColorStop(0.28, theme.skyStops[1]);
  skyGrad.addColorStop(0.55, theme.skyStops[2]);
  skyGrad.addColorStop(0.8, theme.skyStops[3]);
  skyGrad.addColorStop(1, theme.skyStops[4]);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Twinkling Stars in upper sky
  state.stars.forEach((s) => {
    const twinkle = 0.45 + 0.55 * Math.sin(state.time * s.twinkleSpeed + s.phase);
    ctx.fillStyle = `rgba(255, 248, 224, ${theme.starAlpha * twinkle})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  });

  // Massive Glowing Horizon Sun
  const sx = theme.sunX;
  const sy = theme.sunY;
  const sunHalo = ctx.createRadialGradient(sx, sy, 18, sx, sy, 230);
  sunHalo.addColorStop(0, theme.sunCore);
  sunHalo.addColorStop(0.22, theme.sunGlow);
  sunHalo.addColorStop(1, "rgba(255, 160, 60, 0)");
  ctx.fillStyle = sunHalo;
  ctx.beginPath();
  ctx.arc(sx, sy, 230, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = theme.sunCore;
  ctx.beginPath();
  ctx.arc(sx, sy, 42, 0, Math.PI * 2);
  ctx.fill();

  // Volumetric Sunlight Rays
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 4; i++) {
    const sway = Math.sin(state.time * 0.35 + i) * 18;
    const rayGrad = ctx.createLinearGradient(sx, sy, sx - 280 + i * 160 + sway, CANVAS_H);
    rayGrad.addColorStop(0, "rgba(255, 232, 160, 0.12)");
    rayGrad.addColorStop(1, "rgba(255, 200, 100, 0)");
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(sx - 18, sy);
    ctx.lineTo(sx + 18, sy);
    ctx.lineTo(sx - 210 + i * 165 + sway, CANVAS_H);
    ctx.lineTo(sx - 320 + i * 165 + sway, CANVAS_H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Drifting Dramatic Clouds with Golden Illuminated Edges
  state.clouds.forEach((c) => {
    ctx.save();
    ctx.fillStyle = "rgba(74, 42, 68, 0.45)";
    ctx.strokeStyle = "rgba(255, 214, 130, 0.52)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, c.w * 0.5, c.h * 0.48, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - c.w * 0.25, c.y + 4, c.w * 0.32, c.h * 0.38, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + c.w * 0.28, c.y + 5, c.w * 0.3, c.h * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(c.x, c.y + 2, c.w * 0.42, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.restore();
  });
}

function drawBackgroundWaterfallsAndOasis(ctx, theme) {
  // Distant Palace Waterfalls
  const falls = [
    { x: 422, y: 278, w: 12, h: 92 },
    { x: 576, y: 274, w: 12, h: 96 },
  ];
  falls.forEach((f) => {
    const fGrad = ctx.createLinearGradient(f.x, f.y, f.x, f.y + f.h);
    fGrad.addColorStop(0, "#8ff9ff");
    fGrad.addColorStop(1, theme.oasisTop);
    ctx.fillStyle = fGrad;
    ctx.fillRect(f.x, f.y, f.w, f.h);

    ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 10]);
    ctx.lineDashOffset = -state.time * 75;
    ctx.beginPath();
    ctx.moveTo(f.x + f.w * 0.5, f.y);
    ctx.lineTo(f.x + f.w * 0.5, f.y + f.h);
    ctx.stroke();
    ctx.setLineDash([]);

    // Waterfall mist pool glow
    ctx.fillStyle = "rgba(170, 252, 255, 0.38)";
    ctx.beginPath();
    ctx.ellipse(f.x + f.w * 0.5, f.y + f.h, 18 + Math.sin(state.time * 4) * 3, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Reflective Turquoise Oasis River
  const riverGrad = ctx.createLinearGradient(0, 382, 0, 455);
  riverGrad.addColorStop(0, theme.oasisTop);
  riverGrad.addColorStop(1, theme.oasisDeep);
  ctx.fillStyle = riverGrad;
  ctx.beginPath();
  ctx.moveTo(0, 405);
  ctx.quadraticCurveTo(240, 386, 480, 395);
  ctx.quadraticCurveTo(720, 405, CANVAS_W, 388);
  ctx.lineTo(CANVAS_W, 460);
  ctx.lineTo(0, 460);
  ctx.closePath();
  ctx.fill();

  // Animated Sun & Sky Shimmer on Oasis Water
  ctx.save();
  for (let i = 0; i < 14; i++) {
    const rx = ((i * 78 + state.time * 18) % (CANVAS_W + 40)) - 20;
    const ry = 402 + (i % 4) * 9;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(255, 232, 165, 0.45)" : "rgba(180, 252, 255, 0.42)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + 26 + Math.sin(state.time * 3 + i) * 8, ry);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOasisNature(ctx, theme) {
  // Swaying Palm Trees
  drawPalmTree(ctx, 48, 392, 92, -0.14, theme);
  drawPalmTree(ctx, 162, 388, 76, 0.12, theme);
  drawPalmTree(ctx, 792, 386, 84, -0.1, theme);
  drawPalmTree(ctx, 912, 390, 96, 0.15, theme);

  // Exotic Glowing Lotus Flowers along the Oasis
  const flowers = [132, 205, 315, 645, 735, 835];
  flowers.forEach((fx, idx) => {
    const fy = 396 + (idx % 2) * 8;
    ctx.fillStyle = idx % 2 === 0 ? "#ff85b3" : "#78f5ff";
    ctx.beginPath();
    ctx.arc(fx, fy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe885";
    ctx.beginPath();
    ctx.arc(fx, fy - 1, 1.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Distant Gliding Birds
  ctx.strokeStyle = "rgba(42, 20, 28, 0.72)";
  ctx.lineWidth = 1.6;
  state.birds.forEach((b) => {
    const wing = Math.sin(state.time * 7 + b.flapOffset) * 5 * b.scale;
    ctx.beginPath();
    ctx.moveTo(b.x - 7 * b.scale, b.y + wing);
    ctx.quadraticCurveTo(b.x - 3 * b.scale, b.y - 3 * b.scale, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 3 * b.scale, b.y - 3 * b.scale, b.x + 7 * b.scale, b.y + wing);
    ctx.stroke();
  });

  // Fluttering Glowing Butterflies
  state.butterflies.forEach((bf) => {
    const flutter = Math.abs(Math.sin(state.time * 12 + bf.phase));
    ctx.fillStyle = bf.color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(bf.x - 2, bf.y, 3 * flutter + 1, 2.2, -0.4, 0, Math.PI * 2);
    ctx.ellipse(bf.x + 2, bf.y, 3 * flutter + 1, 2.2, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  });
}

function drawPalmTree(ctx, baseX, baseY, height, lean, theme) {
  const sway = Math.sin(state.time * 1.4 + baseX * 0.03) * 5;
  const topX = baseX + lean * height + sway;
  const topY = baseY - height;

  // Curved Trunk
  ctx.strokeStyle = "#5c361d";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(baseX, baseY);
  ctx.quadraticCurveTo(baseX + lean * height * 0.4, baseY - height * 0.55, topX, topY);
  ctx.stroke();

  // Emerald Fronds
  for (let i = 0; i < 6; i++) {
    const ang = -Math.PI * 0.9 + (i / 5) * Math.PI * 1.8 + sway * 0.015;
    const len = 30 + (i % 2) * 8;
    ctx.strokeStyle = i % 2 === 0 ? theme.foliageLight : theme.foliageDark;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + Math.cos(ang) * len * 0.55,
      topY + Math.sin(ang) * len * 0.35 - 6,
      topX + Math.cos(ang) * len,
      topY + Math.sin(ang) * len + 8
    );
    ctx.stroke();
  }
}

function drawTemplePlatforms(ctx, lvl, theme) {
  lvl.platforms.forEach((plat) => {
    const grad = ctx.createLinearGradient(plat.x, plat.y, plat.x, plat.y + plat.h);
    grad.addColorStop(0, theme.stoneLight);
    grad.addColorStop(0.22, theme.stoneBase);
    grad.addColorStop(1, theme.stoneDark);

    ctx.fillStyle = grad;
    ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

    ctx.strokeStyle = "#2b160a";
    ctx.lineWidth = 2;
    ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);

    if (plat.style === "pillar") {
      ctx.fillStyle = theme.accentGold;
      ctx.fillRect(plat.x - 4, plat.y, plat.w + 8, 8);
      ctx.fillRect(plat.x - 4, plat.y + plat.h - 10, plat.w + 8, 10);

      // Glowing Carved Runes on Pillars
      ctx.fillStyle = theme.runeColor;
      ctx.globalAlpha = 0.45 + 0.25 * Math.sin(state.time * 2.5 + plat.x);
      ctx.font = "12px Georgia, serif";
      ctx.textAlign = "center";
      for (let yy = plat.y + 32; yy < plat.y + plat.h - 24; yy += 38) {
        ctx.fillText("◈", plat.x + plat.w / 2, yy);
      }
      ctx.globalAlpha = 1;
    } else {
      // Golden Frieze Trim & Sandstone Masonry Seams
      ctx.fillStyle = theme.accentGold;
      ctx.globalAlpha = 0.42;
      ctx.fillRect(plat.x + 2, plat.y + 2, plat.w - 4, 4);
      ctx.globalAlpha = 1;

      ctx.strokeStyle = "rgba(43, 22, 10, 0.38)";
      ctx.lineWidth = 1;
      for (let xx = plat.x + 48; xx < plat.x + plat.w; xx += 48) {
        ctx.beginPath();
        ctx.moveTo(xx, plat.y + 6);
        ctx.lineTo(xx, plat.y + Math.min(plat.h, 36));
        ctx.stroke();
      }
    }
  });
}

function drawHangingVinesAndBraziers(ctx, lvl, theme) {
  // Hanging Vines under ledges
  lvl.platforms
    .filter((p) => p.style === "ledge")
    .forEach((ledge) => {
      for (let vx = ledge.x + 28; vx < ledge.x + ledge.w - 28; vx += 95) {
        const vLen = 18 + (vx % 14);
        const sway = Math.sin(state.time * 2 + vx * 0.05) * 3;
        ctx.strokeStyle = theme.foliageLight;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(vx, ledge.y + ledge.h);
        ctx.quadraticCurveTo(vx + sway, ledge.y + ledge.h + vLen * 0.5, vx + sway * 1.4, ledge.y + ledge.h + vLen);
        ctx.stroke();
      }
    });

  // Flickering Temple Braziers
  if (!lvl.braziers) return;
  lvl.braziers.forEach((br) => {
    ctx.fillStyle = "#5c361a";
    ctx.beginPath();
    ctx.moveTo(br.x - 10, br.y - 6);
    ctx.lineTo(br.x + 10, br.y - 6);
    ctx.lineTo(br.x + 6, br.y + 6);
    ctx.lineTo(br.x - 6, br.y + 6);
    ctx.closePath();
    ctx.fill();

    const flicker = Math.sin(state.time * 15 + br.x) * 2.5;
    const glow = ctx.createRadialGradient(br.x, br.y - 12, 2, br.x, br.y - 12, 34);
    glow.addColorStop(0, "rgba(255, 240, 160, 0.85)");
    glow.addColorStop(0.4, "rgba(255, 145, 45, 0.35)");
    glow.addColorStop(1, "rgba(255, 100, 20, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(br.x, br.y - 12, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffd966";
    ctx.beginPath();
    ctx.moveTo(br.x - 6, br.y - 6);
    ctx.quadraticCurveTo(br.x + flicker, br.y - 24, br.x + 6, br.y - 6);
    ctx.fill();
  });

  // Gentle Swaying Decorative Temple Banners on Pillars
  lvl.platforms
    .filter((p) => p.style === "pillar")
    .forEach((pil) => {
      const bx = pil.x + pil.w / 2;
      const by = pil.y + 18;
      const sway = Math.sin(state.time * 2.4 + pil.x * 0.05) * 6;
      ctx.save();
      ctx.fillStyle = "#163370";
      ctx.strokeStyle = theme.accentGold;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx - 7, by);
      ctx.lineTo(bx + 7, by);
      ctx.quadraticCurveTo(bx + 7 + sway * 0.6, by + 20, bx + sway, by + 38);
      ctx.quadraticCurveTo(bx - 7 + sway * 0.6, by + 20, bx - 7, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
}

function getPointAlongPolyline(pts, tNorm) {
  let totalLen = 0;
  const segLens = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    segLens.push(l);
    totalLen += l;
  }
  if (totalLen === 0) return pts[0];
  let dist = tNorm * totalLen;
  for (let i = 0; i < segLens.length; i++) {
    if (dist <= segLens[i] || i === segLens.length - 1) {
      const localT = segLens[i] > 0 ? dist / segLens[i] : 0;
      return {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * localT,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * localT,
      };
    }
    dist -= segLens[i];
  }
  return pts[pts.length - 1];
}

function drawChannels(ctx, lvl, theme) {
  lvl.channels.forEach((ch) => {
    if (ch.hidden) return;
    const pts = ch.points;
    if (pts.length < 2) return;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = theme.stoneDark;
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();

    ctx.strokeStyle = theme.stoneBase;
    ctx.lineWidth = 13;
    ctx.stroke();

    if (ch.flow > 0.2) {
      const flowWidth = Math.min(11, 5 + ch.flow * 0.22);
      const flowSpeed = 70 + ch.flow * 2.2;

      ctx.strokeStyle = "#199ee0";
      ctx.lineWidth = flowWidth;
      ctx.stroke();

      ctx.strokeStyle = "#7cf5ff";
      ctx.lineWidth = Math.max(2.5, flowWidth * 0.45);
      ctx.setLineDash([12, 14]);
      ctx.lineDashOffset = -state.time * flowSpeed;
      ctx.stroke();
      ctx.setLineDash([]);

      // Animated Glowing Water Parcels
      ctx.fillStyle = "#c4fdff";
      for (let i = 0; i < 3; i++) {
        const tNorm = ((state.time * (0.45 + ch.flow * 0.01) + i / 3) % 1);
        const pt = getPointAlongPolyline(pts, tNorm);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (ch.blocked) {
      // Visual Backed-Up / Leakage Indicator at channel entry
      const pulse = 5 + Math.sin(state.time * 8) * 2;
      ctx.fillStyle = "rgba(255, 168, 76, 0.75)";
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, pulse, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });
}

function drawBasins(ctx, lvl, theme) {
  lvl.basins.forEach((b) => {
    ctx.fillStyle = "#150e09";
    ctx.fillRect(b.x, b.y, b.w, b.h);

    if (b.visualLevel === undefined) b.visualLevel = b.level;
    const fillRatio = Math.max(0, Math.min(1, b.visualLevel / b.capacity));
    const waterH = (b.h - 8) * fillRatio;

    if (waterH > 1) {
      const wy = b.y + b.h - waterH;
      const wGrad = ctx.createLinearGradient(b.x, wy, b.x, b.y + b.h);
      wGrad.addColorStop(0, b.isOverflow ? "#7a6345" : "#5cf2ff");
      wGrad.addColorStop(0.35, b.isOverflow ? "#59452e" : "#1c98db");
      wGrad.addColorStop(1, b.isOverflow ? "#3b2b1a" : "#0b497d");

      ctx.fillStyle = wGrad;
      ctx.beginPath();
      ctx.moveTo(b.x + 3, b.y + b.h - 2);
      ctx.lineTo(b.x + 3, wy);
      for (let wx = b.x + 3; wx <= b.x + b.w - 3; wx += 8) {
        const wave = Math.sin(state.time * 4.2 + wx * 0.09) * 2.2;
        ctx.lineTo(wx, wy + wave);
      }
      ctx.lineTo(b.x + b.w - 3, b.y + b.h - 2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(210, 252, 255, 0.78)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let wx = b.x + 6; wx <= b.x + b.w - 6; wx += 8) {
        const wave = Math.sin(state.time * 4.2 + wx * 0.09) * 2.2;
        if (wx === b.x + 6) ctx.moveTo(wx, wy + wave);
        else ctx.lineTo(wx, wy + wave);
      }
      ctx.stroke();

      // Rising Water Bubbles
      if (!b.isOverflow && waterH > 14) {
        ctx.fillStyle = "rgba(215, 254, 255, 0.65)";
        for (let i = 0; i < 4; i++) {
          const bx = b.x + 18 + ((i * 43 + b.x) % (b.w - 36));
          const by = b.y + b.h - 6 - ((state.time * 24 + i * 19) % Math.max(8, waterH - 8));
          ctx.beginPath();
          ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.strokeStyle = b.isTarget ? theme.accentGold : theme.stoneLight;
    ctx.lineWidth = 4;
    ctx.strokeRect(b.x, b.y, b.w, b.h);

    // Decorative Bronze Corner Brackets
    ctx.fillStyle = theme.accentGold;
    const cs = 7;
    ctx.fillRect(b.x - 2, b.y - 2, cs, cs);
    ctx.fillRect(b.x + b.w - cs + 2, b.y - 2, cs, cs);
    ctx.fillRect(b.x - 2, b.y + b.h - cs + 2, cs, cs);
    ctx.fillRect(b.x + b.w - cs + 2, b.y + b.h - cs + 2, cs, cs);

    ctx.fillStyle = "#f6e7c8";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    const label = b.isSource
      ? `SPRING (${Math.round(b.level)}%)`
      : b.isOverflow
      ? "SAND PIT"
      : b.isTarget
      ? `OBELISK WELL (${Math.round(fillRatio * 100)}%)`
      : `RESERVOIR (${Math.round(fillRatio * 100)}%)`;
    ctx.fillText(label, b.x + b.w / 2, b.y + b.h + 15);
  });
}

function drawObelisks(ctx, lvl, theme) {
  lvl.obelisks.forEach((ob) => {
    const basin = getBasin(ob.basinId);
    const ratio = basin ? Math.min(1, basin.level / basin.capacity) : 0;

    const baseX = ob.x;
    const baseY = ob.y;
    const halfBase = ob.width / 2;
    const halfTop = halfBase * 0.62;
    const shaftTopY = baseY - ob.height + 26;
    const tipY = baseY - ob.height;

    // Dynamic Lighting Aura & Skyward Beacon around Activated Obelisks
    if (ratio > 0.08) {
      ctx.save();
      const auraGrad = ctx.createRadialGradient(baseX, baseY - ob.height * 0.5, 8, baseX, baseY - ob.height * 0.5, 85);
      auraGrad.addColorStop(0, `rgba(92, 242, 255, ${0.26 * ratio})`);
      auraGrad.addColorStop(1, "rgba(92, 242, 255, 0)");
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(baseX, baseY - ob.height * 0.5, 85, 0, Math.PI * 2);
      ctx.fill();

      if (ratio >= 0.99) {
        const beamGrad = ctx.createLinearGradient(baseX, tipY, baseX, 0);
        beamGrad.addColorStop(0, "rgba(140, 250, 255, 0.42)");
        beamGrad.addColorStop(1, "rgba(255, 224, 130, 0)");
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(baseX - 6, tipY);
        ctx.lineTo(baseX + 6, tipY);
        ctx.lineTo(baseX + 26, 0);
        ctx.lineTo(baseX - 26, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    const grad = ctx.createLinearGradient(baseX - halfBase, baseY, baseX + halfBase, baseY);
    grad.addColorStop(0, theme.stoneDark);
    grad.addColorStop(0.45, theme.stoneLight);
    grad.addColorStop(1, theme.stoneBase);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(baseX - halfBase, baseY);
    ctx.lineTo(baseX - halfTop, shaftTopY);
    ctx.lineTo(baseX, tipY);
    ctx.lineTo(baseX + halfTop, shaftTopY);
    ctx.lineTo(baseX + halfBase, baseY);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = ratio >= 0.99 ? "#85f7ff" : "#3a1d0d";
    ctx.lineWidth = ratio >= 0.99 ? 2.5 : 2;
    ctx.stroke();

    ctx.fillStyle = ratio >= 0.99 ? "#fff0a8" : theme.accentGold;
    ctx.beginPath();
    ctx.moveTo(baseX - halfTop, shaftTopY);
    ctx.lineTo(baseX, tipY);
    ctx.lineTo(baseX + halfTop, shaftTopY);
    ctx.closePath();
    ctx.fill();

    const count = ob.symbols.length;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 17px Georgia, serif";

    for (let i = 0; i < count; i++) {
      const sy = baseY - 26 - (i / count) * (ob.height - 62);
      const threshold = (i + 1) / count;
      const isLit = ratio >= threshold - 0.05;

      if (isLit) {
        ctx.save();
        ctx.shadowColor = theme.runeColor;
        ctx.shadowBlur = 14;
        ctx.fillStyle = "#b8fbff";
        ctx.fillText(ob.symbols[i], baseX, sy);
        ctx.restore();
      } else {
        ctx.fillStyle = "rgba(42, 22, 10, 0.55)";
        ctx.fillText(ob.symbols[i], baseX, sy);
      }
    }
  });
}

function drawPumps(ctx, lvl, theme) {
  lvl.pumps.forEach((p) => {
    const dx = p.x2 - p.x1;
    const dy = p.y2 - p.y1;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const isHovered = state.hoverTarget && state.hoverTarget.id === p.id;

    ctx.save();
    ctx.translate(p.x1, p.y1);
    ctx.rotate(angle);

    if (p.active || isHovered) {
      ctx.shadowColor = p.active ? "#ffd35c" : "#fff1b8";
      ctx.shadowBlur = p.active ? 18 : 10;
    }

    ctx.fillStyle = p.active ? "rgba(38, 140, 195, 0.38)" : "rgba(25, 16, 10, 0.72)";
    ctx.strokeStyle = p.active ? "#ffd35c" : theme.stoneLight;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(0, -14, len, 28, 8);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(4, -11, len - 8, 22);
    ctx.clip();

    ctx.strokeStyle = p.active ? "#ffe07d" : "#a8743a";
    ctx.lineWidth = 4;
    const spacing = 18;
    const offset = (p.phase * 12) % spacing;

    for (let x = -spacing + offset; x < len + spacing; x += spacing) {
      ctx.beginPath();
      ctx.moveTo(x, -11);
      ctx.lineTo(x + 11, 11);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = "#f4c96b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();

    // Visible Water Droplets Moving Through the Screw
    if (p.active) {
      ctx.fillStyle = "#8af7ff";
      for (let i = 0; i < 4; i++) {
        const wx = ((p.phase * 18 + i * (len / 4)) % (len - 16)) + 8;
        const wy = Math.sin(wx * 0.14 - p.phase) * 6;
        ctx.beginPath();
        ctx.arc(wx, wy, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Bronze Mechanical End Collars
    ctx.fillStyle = "#c98c2b";
    ctx.strokeStyle = "#fff1b8";
    ctx.lineWidth = 1.5;
    ctx.fillRect(-3, -16, 9, 32);
    ctx.strokeRect(-3, -16, 9, 32);
    ctx.fillRect(len - 6, -16, 9, 32);
    ctx.strokeRect(len - 6, -16, 9, 32);

    ctx.restore();

    const mx = (p.x1 + p.x2) / 2;
    const my = (p.y1 + p.y2) / 2 - 26;
    ctx.fillStyle = p.active ? "#f4c96b" : "#2b1a0e";
    ctx.strokeStyle = "#f4c96b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(mx, my, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.active ? "#1c1005" : "#f4c96b";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.key, mx, my);
  });
}

function drawDiverters(ctx, lvl, theme) {
  lvl.diverters.forEach((d) => {
    const isHovered = state.hoverTarget && state.hoverTarget.id === d.id;

    ctx.save();
    if (isHovered) {
      ctx.shadowColor = "#ffd35c";
      ctx.shadowBlur = 14;
    }

    ctx.fillStyle = theme.stoneDark;
    ctx.strokeStyle = theme.accentGold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(d.x, d.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const targetAngle = d.state === 0 ? -0.65 : 0.65;
    if (d.animAngle === undefined) d.animAngle = targetAngle;
    const leverAngle = d.animAngle;
    ctx.strokeStyle = "#ffe07d";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x + Math.sin(leverAngle) * 20, d.y - Math.cos(leverAngle) * 20);
    ctx.stroke();

    ctx.fillStyle = "#4ce8ff";
    ctx.beginPath();
    ctx.arc(d.x + Math.sin(leverAngle) * 20, d.y - Math.cos(leverAngle) * 20, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffe8a3";
    ctx.font = "bold 10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(d.labels[d.state], d.x, d.y - 26);

    ctx.restore();
  });
}

function drawParticles(ctx) {
  state.waterParticles.forEach((p) => {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = `rgba(125, 240, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  });

  state.etchParticles.forEach((p) => {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  });

  state.clickRipples.forEach((r) => {
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });

  // Sandstorm & Wind Ribbons in Challenging Levels
  if (state.highParticles && state.level && ["aqueduct", "sanctum", "celestialOasis"].includes(state.level.themeKey)) {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 214, 145, 0.14)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const wx = ((state.time * (95 + i * 20) + i * 240) % (CANVAS_W + 180)) - 140;
      const wy = 140 + i * 75 + Math.sin(state.time * 2 + i) * 12;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 65, wy - 8, wx + 130, wy + 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawSelectionHighlight(ctx, lvl) {
  if (state.mode !== "playing" || !lvl) return;
  const items = getAllInteractives();
  const target = items.find((i) => i.id === state.selectedId) ||
    (state.hoverTarget ? items.find((i) => i.id === state.hoverTarget.id) : null);
  if (!target) return;

  const pulse = 22 + Math.sin(state.time * 5) * 3;
  ctx.save();
  ctx.translate(target.x, target.y);
  ctx.rotate(state.time * 0.9);
  ctx.strokeStyle = "#69f5ff";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

const TUTORIAL_STEPS = [
  {
    title: "1. Your Sacred Objective",
    body: "Fill the glowing Obelisk Well to 100% before your Spring Reserve runs dry. Watch the progress bars in the top HUD!",
    targetType: "basin",
    targetId: "ob1_basin",
  },
  {
    title: "2. Rotate Archimedes Screws",
    body: "Click Screw 1 (or press 1, or select with Tab & press Space/E) to lift spring water up into the middle reservoir.",
    targetType: "pump",
    targetId: "p1",
  },
  {
    title: "3. Chain Upper Aqueducts",
    body: "Once water reaches the middle reservoir, activate Screw 2 (or press 2) to channel water to the Obelisk!",
    targetType: "pump",
    targetId: "p2",
  },
  {
    title: "4. Gates, Switches & Diverters",
    body: "In deeper chambers, click Sluice Diverters, Switches, Gates, and Sand piles—or use the Ancient Mechanism Console below.",
    targetType: "none",
  },
  {
    title: "5. Hidden Relics & Hints",
    body: "Watch for faint glowing glyphs on pillars to discover Ancient Relics! Press H (or ?) anytime for a contextual hint.",
    targetType: "rune",
    targetId: "sr_oasis",
  },
];

function drawTutorialHighlight(ctx, lvl) {
  if (!state.tutorialActive || state.mode !== "playing" || !lvl) return;
  const step = TUTORIAL_STEPS[state.tutorialStep];
  if (!step || step.targetType === "none") return;

  let tx = 0;
  let ty = 0;
  let found = false;

  if (step.targetType === "basin") {
    const b = lvl.basins.find((x) => x.id === step.targetId);
    if (b) {
      tx = b.x + b.w / 2;
      ty = b.y + b.h / 2;
      found = true;
    }
  } else if (step.targetType === "pump") {
    const p = lvl.pumps.find((x) => x.id === step.targetId);
    if (p) {
      tx = (p.x1 + p.x2) / 2;
      ty = (p.y1 + p.y2) / 2;
      found = true;
    }
  } else if (step.targetType === "rune" && lvl.secretRunes) {
    const sr = lvl.secretRunes.find((x) => x.id === step.targetId);
    if (sr) {
      tx = sr.x;
      ty = sr.y;
      found = true;
    }
  }

  if (!found) return;
  const pulse = 30 + Math.sin(state.time * 6) * 5;
  const bounce = Math.sin(state.time * 6) * 5;

  ctx.save();
  ctx.strokeStyle = "#ffe07d";
  ctx.shadowColor = "#ffd35c";
  ctx.shadowBlur = 14;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(tx, ty, pulse, 0, Math.PI * 2);
  ctx.stroke();

  // Bouncing golden arrow above target
  ctx.fillStyle = "#ffe07d";
  ctx.font = "bold 20px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("▼", tx, ty - pulse - 10 + bounce);
  ctx.restore();
}

function updateTutorialUI() {
  const card = document.getElementById("tutorial-card");
  if (!card) return;
  if (!state.tutorialActive) {
    card.classList.add("hidden");
    return;
  }
  card.classList.remove("hidden");
  const step = TUTORIAL_STEPS[state.tutorialStep];
  document.getElementById("tut-step-badge").textContent = `STEP ${state.tutorialStep + 1} OF ${TUTORIAL_STEPS.length}`;
  document.getElementById("tut-title").textContent = step.title;
  document.getElementById("tut-body").textContent = step.body;

  document.getElementById("btn-tut-prev").disabled = state.tutorialStep === 0;
  const isLast = state.tutorialStep >= TUTORIAL_STEPS.length - 1;
  document.getElementById("btn-tut-next").classList.toggle("hidden", isLast);
  document.getElementById("btn-tut-finish").classList.toggle("hidden", !isLast);
}

function startTutorial() {
  state.tutorialActive = true;
  state.tutorialStep = 0;
  transitionTo(() => {
    showOverlay(null);
    loadLevel(0, true);
    updateTutorialUI();
  });
}

function endTutorial() {
  state.tutorialActive = false;
  updateTutorialUI();
}

function drawMagicalMotes(ctx) {
  const limit = state.highParticles ? state.magicMotes.length : 18;
  for (let i = 0; i < limit; i++) {
    const m = state.magicMotes[i];
    const pulse = 0.35 + 0.55 * Math.sin(state.time * 2.4 + m.phase);
    ctx.fillStyle = m.isTurquoise
      ? `rgba(105, 245, 255, ${pulse * 0.6})`
      : `rgba(255, 224, 130, ${pulse * 0.65})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* =========================================================
   7. Level Loading & Physics Simulation
   ========================================================= */
function cloneLevel(index) {
  return JSON.parse(JSON.stringify(LEVELS[index]));
}

function loadLevel(index, showHUD = true) {
  state.currentLevelIndex = index;
  state.level = cloneLevel(index);
  state.waterParticles = [];
  state.etchParticles = [];
  state.clickRipples = [];
  state.lastEtchedSteps = {};
  state.stuckTimer = 0;
  state.stuckHintShown = false;
  state.levelTime = 0;
  lastHudCache.pct = -1;
  lastHudCache.resPct = -1;
  lastHudCache.cisterns = "";
  lastHudCache.status = "";

  state.level.pumps.forEach((p) => {
    p.phase = 0;
  });

  if (showHUD) {
    state.mode = "playing";
    const all = getAllInteractives();
    state.selectedId = all.length > 0 ? all[0].id : null;
    document.getElementById("hud-bar").classList.remove("hidden");
    document.getElementById("control-panel").classList.remove("hidden");
    document.getElementById("hud-level-name").textContent = `${state.level.numeral}. ${state.level.name}`;
    const toast = document.getElementById("objective-toast");
    document.getElementById("objective-text").textContent = state.level.objective;
    toast.classList.remove("hidden");

    // Cinematic Level Intro Banner & Camera Pan
    state.parallax.x = 14;
    const introBanner = document.getElementById("level-intro-banner");
    if (introBanner) {
      document.getElementById("intro-numeral").textContent = `CHAMBER ${state.level.numeral}`;
      document.getElementById("intro-name").textContent = state.level.name;
      introBanner.classList.remove("hidden");
      introBanner.style.animation = "none";
      void introBanner.offsetWidth;
      introBanner.style.animation = "";
    }
    sound.startAmbience(state.level.themeKey);

    updateHUD();
    renderControlPanel();
  }
}

function getBasin(id) {
  return state.level.basins.find((b) => b.id === id);
}

function getChannel(id) {
  return state.level.channels.find((c) => c.id === id);
}

function getDiverter(id) {
  return state.level.diverters.find((d) => d.id === id);
}

let lastBlockFeedbackTime = -10;

function updateSimulation(dt) {
  const lvl = state.level;
  if (!lvl) return;

  lvl.channels.forEach((ch) => {
    ch.flow = 0;
    ch.blocked = false;
  });

  if (window.PuzzleEngine) {
    window.PuzzleEngine.updateMechanisms(lvl, dt, state.time, showFeedback);
  }

  lvl.diverters.forEach((d) => {
    const target = d.state === 0 ? -0.65 : 0.65;
    if (d.animAngle === undefined) d.animAngle = target;
    d.animAngle += (target - d.animAngle) * Math.min(1, dt * 12);
  });

  // Smooth water-level visual interpolation
  lvl.basins.forEach((b) => {
    if (b.visualLevel === undefined) b.visualLevel = b.level;
    b.visualLevel += (b.level - b.visualLevel) * Math.min(1, dt * 10);
  });

  const diffCfg = DIFFICULTIES[state.difficulty] || DIFFICULTIES.adventurer;
  state.levelTime += dt;

  const springs = lvl.basins.filter((b) => b.isSource);
  springs.forEach((sp) => {
    if (sp.level > 0) {
      sp.level = Math.max(0, sp.level - lvl.evaporationRate * diffCfg.evapMult * dt);
    }
  });

  // Pump-driven water transfer (affected by source water pressure)
  lvl.pumps.forEach((pump) => {
    const sourceBasin = getBasin(pump.fromBasin);
    const targetChannel = getChannel(pump.toChannel);
    if (pump.active && sourceBasin && sourceBasin.level > 0.2) {
      const pressure = 0.72 + 0.42 * (sourceBasin.level / sourceBasin.capacity);
      pump.phase += dt * (5.5 + 3.5 * pressure);
      const effectiveRate = pump.rate * pressure;
      const transfer = Math.min(sourceBasin.level, effectiveRate * dt);
      sourceBasin.level -= transfer;
      if (targetChannel) {
        targetChannel.flow += transfer / dt;
      }
      if (Math.random() < 0.35) {
        spawnWaterSplash(pump.x2, pump.y2, 1);
      }
    }
  });

  // Gravity-fed multi-reservoir transfer channels
  lvl.channels.forEach((ch) => {
    if (!ch.fromBasin) return;
    const src = getBasin(ch.fromBasin);
    if (src && src.level > 0.2) {
      const rate = (ch.gravityRate || 12) * (0.5 + 0.5 * (src.level / src.capacity));
      const transfer = Math.min(src.level, rate * dt);
      src.level -= transfer;
      ch.flow += transfer / dt;
    }
  });

  lvl.channels.forEach((ch) => {
    if (ch.flow <= 0) return;

    if (window.PuzzleEngine) {
      const cond = window.PuzzleEngine.evaluateChannelConditions(lvl, ch);
      if (!cond.allowed) {
        ch.blocked = true;
        ch.flow = 0;
        if (Math.random() < 0.3) {
          spawnWaterSplash(ch.points[0].x, ch.points[0].y + 6, 1);
        }
        if (cond.reason && state.time - lastBlockFeedbackTime > 4) {
          lastBlockFeedbackTime = state.time;
          showFeedback(`${cond.reason} — water leaking!`);
        }
        return;
      }
      ch.flow *= cond.multiplier;
    }

    if (ch.toDiverter) {
      const div = getDiverter(ch.toDiverter);
      if (div) {
        const outChannels = lvl.channels.filter(
          (c) => c.fromDiverter === div.id && c.diverterState === div.state
        );
        outChannels.forEach((outCh) => {
          outCh.flow += ch.flow / outChannels.length;
        });
      }
    } else if (ch.toChannel) {
      const nextCh = getChannel(ch.toChannel);
      if (nextCh) {
        nextCh.flow += ch.flow;
      }
    } else if (ch.toBasin) {
      const dest = getBasin(ch.toBasin);
      if (dest) {
        const amount = ch.flow * dt;
        const space = Math.max(0, dest.capacity - dest.level);
        if (space <= 0.05 && !dest.isOverflow) {
          // Overflow leakage when target cistern is already full
          if (Math.random() < 0.35) {
            spawnWaterSplash(dest.x + dest.w / 2, dest.y, 1);
          }
        } else {
          dest.level = Math.min(dest.capacity, dest.level + amount);
          if (dest.isOverflow && state.time - lastBlockFeedbackTime > 4) {
            lastBlockFeedbackTime = state.time;
            showFeedback("Water is draining into the Sand Pit — redirect the Diverter!");
          }
        }
        const endPt = ch.points[ch.points.length - 1];
        if (Math.random() < 0.45) {
          spawnWaterSplash(endPt.x, endPt.y, 1);
        }
      }
    }
  });

  let totalTargetFill = 0;
  let totalTargetCap = 0;

  lvl.obelisks.forEach((ob) => {
    const basin = getBasin(ob.basinId);
    const ratio = basin ? Math.min(1, basin.level / basin.capacity) : 0;
    totalTargetFill += basin ? Math.min(basin.level, basin.capacity) : 0;
    totalTargetCap += basin ? basin.capacity : 100;

    const litCount = Math.floor(ratio * ob.symbols.length);
    const prevLit = state.lastEtchedSteps[ob.id] || 0;
    if (litCount > prevLit) {
      state.lastEtchedSteps[ob.id] = litCount;
      sound.playEtchChime(litCount - 1);
      for (let i = 0; i < 8; i++) {
        spawnEtchSparkle(ob.x, ob.y - 30 - ratio * (ob.height - 50));
      }
    }
    if (ratio > 0.1 && Math.random() < 0.15 * ratio) {
      spawnEtchSparkle(ob.x, ob.y - 20 - Math.random() * ratio * (ob.height - 40));
    }
    if (ratio >= 0.99 && !ob.awakened) {
      ob.awakened = true;
      spawnClickRipple(ob.x, ob.y - ob.height * 0.5, "#7df4ff");
      for (let i = 0; i < 12; i++) {
        spawnEtchSparkle(ob.x, ob.y - ob.height * 0.6);
      }
      showFeedback("Obelisk Cistern Awakened!");
    }
  });

  updateHUD();

  const overallProgress = totalTargetCap > 0 ? totalTargetFill / totalTargetCap : 0;
  const diffThreshold = (DIFFICULTIES[state.difficulty] || DIFFICULTIES.adventurer).stuckThreshold;
  if (overallProgress < 0.01) {
    state.stuckTimer = (state.stuckTimer || 0) + dt;
    if (state.stuckTimer > diffThreshold && !state.stuckHintShown) {
      state.stuckHintShown = true;
      showFeedback("Stuck? Press H or click ? for a puzzle hint!");
    }
  } else {
    state.stuckTimer = 0;
  }

  const totalSpringLevel = springs.reduce((s, b) => s + b.level, 0);
  const totalSpringCap = springs.reduce((s, b) => s + b.capacity, 0);
  const springPct = totalSpringCap > 0 ? (totalSpringLevel / totalSpringCap) * 100 : 0;

  if (overallProgress >= 0.995) {
    triggerVictory(springPct);
    return;
  }

  const midWater = lvl.basins
    .filter((b) => !b.isSource && !b.isTarget && !b.isOverflow)
    .reduce((acc, b) => acc + b.level, 0);

  if (springs.length > 0 && totalSpringLevel <= 0.1 && midWater <= 0.5) {
    triggerGameOver();
  }
}

function updateLivingWorld(dt) {
  state.clouds.forEach((c) => {
    c.x += c.speed * dt;
    if (c.x - c.w > CANVAS_W + 40) {
      c.x = -c.w - 40;
    }
  });

  state.birds.forEach((b) => {
    b.x += b.speed * dt;
    if (b.x > CANVAS_W + 30) {
      b.x = -30;
    }
  });

  state.butterflies.forEach((bf) => {
    bf.x = bf.baseX + Math.sin(state.time * 1.4 + bf.phase) * 28;
    bf.y = bf.baseY + Math.cos(state.time * 2.1 + bf.phase) * 14;
  });

  state.magicMotes.forEach((m) => {
    m.x += m.vx * dt;
    m.y += m.vy * dt + Math.sin(state.time * 1.5 + m.phase) * 0.2;
    if (m.x > CANVAS_W + 10) m.x = -10;
    if (m.y < -10) m.y = CANVAS_H + 10;
  });

  for (let i = state.waterParticles.length - 1; i >= 0; i--) {
    const p = state.waterParticles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.waterParticles[i] = state.waterParticles[state.waterParticles.length - 1];
      state.waterParticles.pop();
      continue;
    }
    p.vy += 190 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  for (let i = state.etchParticles.length - 1; i >= 0; i--) {
    const p = state.etchParticles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.etchParticles[i] = state.etchParticles[state.etchParticles.length - 1];
      state.etchParticles.pop();
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  for (let i = state.clickRipples.length - 1; i >= 0; i--) {
    const r = state.clickRipples[i];
    r.life -= dt;
    if (r.life <= 0) {
      state.clickRipples[i] = state.clickRipples[state.clickRipples.length - 1];
      state.clickRipples.pop();
      continue;
    }
    r.radius += 58 * dt;
  }

  if (state.celebrationFlash > 0) {
    state.celebrationFlash = Math.max(0, state.celebrationFlash - dt * 1.4);
  }
}

/* =========================================================
   8. Input Handling & UI Wiring
   ========================================================= */
function getCanvasCoords(e) {
  const canvas = document.getElementById("game-canvas");
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * CANVAS_W,
    y: ((e.clientY - rect.top) / rect.height) * CANVAS_H,
  };
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

function findInteractiveAt(x, y) {
  if (!state.level) return null;

  for (const d of state.level.diverters) {
    if (Math.hypot(x - d.x, y - d.y) <= 26) {
      return { type: "diverter", id: d.id, obj: d };
    }
  }

  for (const p of state.level.pumps) {
    const dist = pointToSegmentDist(x, y, p.x1, p.y1, p.x2, p.y2);
    const badgeDist = Math.hypot(x - (p.x1 + p.x2) / 2, y - ((p.y1 + p.y2) / 2 - 26));
    if (dist <= 22 || badgeDist <= 18) {
      return { type: "pump", id: p.id, obj: p };
    }
  }

  return null;
}

let feedbackTimerId = null;
function showFeedback(message) {
  const el = document.getElementById("feedback-toast");
  if (!el || !message) return;
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(feedbackTimerId);
  feedbackTimerId = setTimeout(() => {
    el.classList.add("hidden");
  }, 2800);
}

function spawnClickRipple(x, y, color = "#69f5ff") {
  state.clickRipples.push({
    x,
    y,
    radius: 10,
    life: 0.45,
    maxLife: 0.45,
    color,
  });
}

function getAllInteractives() {
  const lvl = state.level;
  if (!lvl) return [];
  const list = [];

  lvl.pumps.forEach((p) => {
    list.push({
      type: "pump",
      id: p.id,
      label: `Screw ${p.key}`,
      status: p.active ? "ON" : "OFF",
      active: p.active,
      x: (p.x1 + p.x2) / 2,
      y: (p.y1 + p.y2) / 2,
      obj: p,
    });
  });

  lvl.diverters.forEach((d, idx) => {
    list.push({
      type: "diverter",
      id: d.id,
      label: `Diverter ${idx + 1}`,
      status: d.labels[d.state],
      active: true,
      x: d.x,
      y: d.y,
      obj: d,
    });
  });

  if (lvl.switches) {
    lvl.switches.forEach((sw) => {
      list.push({
        type: "switch",
        id: sw.id,
        label: `Switch ${sw.label}`,
        status: `${sw.usesLeft} left`,
        active: sw.active,
        disabled: sw.usesLeft <= 0,
        x: sw.x,
        y: sw.y,
        obj: sw,
      });
    });
  }

  if (lvl.rotators) {
    lvl.rotators.forEach((rot, idx) => {
      list.push({
        type: "rotator",
        id: rot.id,
        label: `Rotator ${idx + 1}`,
        status: rot.labels ? rot.labels[rot.state] : `${rot.state}`,
        active: true,
        x: rot.x,
        y: rot.y,
        obj: rot,
      });
    });
  }

  if (lvl.sandBlockages) {
    lvl.sandBlockages.forEach((sb, idx) => {
      if (!sb.cleared) {
        list.push({
          type: "sand",
          id: sb.id,
          label: `Sand ${idx + 1}`,
          status: "BLOCKED",
          active: false,
          x: sb.x,
          y: sb.y,
          obj: sb,
        });
      }
    });
  }

  return list;
}

function activateInteractive(item) {
  if (!item || state.mode !== "playing") return;
  state.selectedId = item.id;

  if (item.type === "pump") {
    item.obj.active = !item.obj.active;
    sound.playPumpToggle(item.obj.active);
    spawnClickRipple(item.x, item.y, item.obj.active ? "#ffd35c" : "#69f5ff");
    showFeedback(`${item.label} ${item.obj.active ? "activated" : "stopped"}`);
  } else if (item.type === "diverter") {
    item.obj.state = item.obj.state === 0 ? 1 : 0;
    sound.playDiverter();
    spawnClickRipple(item.x, item.y, "#69f5ff");
    showFeedback(`${item.label} switched to ${item.obj.labels[item.obj.state]}`);
  } else if (window.PuzzleEngine) {
    const res = window.PuzzleEngine.handleMechanismClick(state.level, item.x, item.y);
    if (res.handled) {
      if (res.soundType === "error") sound.playGameOver();
      else if (res.soundType === "switch" || res.soundType === "diverter") sound.playDiverter();
      else sound.playClick();
      spawnClickRipple(item.x, item.y, res.soundType === "error" ? "#e05a47" : "#69f5ff");
      if (res.message) showFeedback(res.message);
    }
  }
  renderControlPanel();
}

function renderControlPanel() {
  const container = document.getElementById("control-buttons");
  const labelEl = document.getElementById("selected-mech-label");
  if (!container || !labelEl) return;

  const items = getAllInteractives();
  container.innerHTML = "";

  const selected = items.find((i) => i.id === state.selectedId);
  labelEl.textContent = selected
    ? `Selected: ${selected.label} [${selected.status}]`
    : "Selected: None (Click or press Tab)";

  items.forEach((item) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mech-btn";
    if (item.active) btn.classList.add("is-active");
    if (item.id === state.selectedId) btn.classList.add("is-selected");
    if (item.disabled) btn.disabled = true;

    btn.textContent = `${item.label}: ${item.status}`;
    btn.addEventListener("click", () => {
      activateInteractive(item);
    });
    container.appendChild(btn);
  });
}

function handleCanvasClick(e) {
  if (state.mode !== "playing") return;
  const pos = getCanvasCoords(e);

  if (window.PuzzleEngine) {
    const mechRes = window.PuzzleEngine.handleMechanismClick(state.level, pos.x, pos.y);
    if (mechRes.handled) {
      if (mechRes.soundType === "error") sound.playGameOver();
      else if (mechRes.soundType === "relic") {
        sound.playEtchChime(5);
        for (let i = 0; i < 10; i++) spawnEtchSparkle(pos.x, pos.y);
        if (mechRes.relicId && !state.collectedRelics.includes(mechRes.relicId)) {
          state.collectedRelics.push(mechRes.relicId);
          if (state.collectedRelics.length >= RELICS.length) {
            unlockAchievement("secret_seeker");
          }
          saveProgress();
        }
      } else if (mechRes.soundType === "switch" || mechRes.soundType === "diverter") sound.playDiverter();
      else sound.playClick();
      spawnClickRipple(pos.x, pos.y, mechRes.soundType === "error" ? "#e05a47" : mechRes.soundType === "relic" ? "#ffe07d" : "#69f5ff");
      if (mechRes.message) showFeedback(mechRes.message);
      renderControlPanel();
      return;
    }
  }

  const hit = findInteractiveAt(pos.x, pos.y);
  if (!hit) return;

  const items = getAllInteractives();
  const matched = items.find((i) => i.id === hit.id);
  if (matched) {
    activateInteractive(matched);
  }
}

function handleCanvasMove(e) {
  const pos = getCanvasCoords(e);
  // Subtle parallax camera target based on pointer position (-14..+14)
  state.parallax.targetX = ((pos.x / CANVAS_W) - 0.5) * -28;

  if (state.mode !== "playing") {
    state.hoverTarget = null;
    return;
  }
  state.hoverTarget = findInteractiveAt(pos.x, pos.y);
}

function handleKeyDown(e) {
  if (!state.level) return;

  if (state.mode === "intro") {
    if (e.key === " " || e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      finishIntro();
    }
    return;
  }

  if (e.key === "p" || e.key === "P" || e.key === "Escape") {
    if (state.mode === "playing") {
      sound.playClick();
      state.mode = "paused";
      sound.stopAmbience();
      showOverlay("screen-pause");
    } else if (state.mode === "paused") {
      sound.playClick();
      state.mode = "playing";
      if (state.level) sound.startAmbience(state.level.themeKey);
      showOverlay(null);
    } else if (e.key === "Escape" && state.mode === "title") {
      sound.playClick();
      showOverlay("screen-title");
    }
    return;
  }

  if (state.mode !== "playing") return;

  // Quick pump hotkeys 1, 2, 3
  const pump = state.level.pumps.find((p) => p.key === e.key);
  if (pump) {
    const item = getAllInteractives().find((i) => i.id === pump.id);
    if (item) activateInteractive(item);
    return;
  }

  // Cycle selection with Tab or ArrowLeft / ArrowRight
  if (e.key === "Tab" || e.key === "ArrowRight" || e.key === "ArrowLeft") {
    e.preventDefault();
    const items = getAllInteractives();
    if (items.length === 0) return;
    const idx = items.findIndex((i) => i.id === state.selectedId);
    const dir = e.key === "ArrowLeft" ? -1 : 1;
    const nextIdx = idx === -1 ? 0 : (idx + dir + items.length) % items.length;
    state.selectedId = items[nextIdx].id;
    sound.playClick();
    renderControlPanel();
    return;
  }

  // Activate selected mechanism with configured keys
  const isActKey = state.activateAltKeys
    ? e.key === "f" || e.key === "F" || e.key === "Enter"
    : e.key === " " || e.key === "Enter" || e.key === "e" || e.key === "E";
  if (isActKey) {
    e.preventDefault();
    const items = getAllInteractives();
    const selected = items.find((i) => i.id === state.selectedId) || items[0];
    if (selected) activateInteractive(selected);
    return;
  }

  // Hint (H) & Restart (R)
  if (e.key === "h" || e.key === "H") {
    sound.playClick();
    const msg = window.PuzzleEngine
      ? window.PuzzleEngine.getContextualHint(state.level)
      : state.level.hint || state.level.objective;
    showFeedback(`Hint: ${msg}`);
  } else if (e.key === "r" || e.key === "R") {
    sound.playClick();
    transitionTo(() => {
      showOverlay(null);
      loadLevel(state.currentLevelIndex, true);
    });
  }
}

function showOverlay(id) {
  document.querySelectorAll(".overlay-screen").forEach((el) => el.classList.remove("active"));
  if (id) {
    document.getElementById(id).classList.add("active");
  }
}

function transitionTo(callback) {
  sound.playTransition();
  const curtain = document.getElementById("transition-curtain");
  curtain.classList.add("active");
  setTimeout(() => {
    callback();
    curtain.classList.remove("active");
  }, 300);
}

const lastHudCache = { pct: -1, resPct: -1, cisterns: "", status: "" };

function updateHUD() {
  const lvl = state.level;
  if (!lvl) return;

  const targets = lvl.basins.filter((b) => b.isTarget);
  const totalFill = targets.reduce((sum, b) => sum + Math.min(b.level, b.capacity), 0);
  const totalCap = targets.reduce((sum, b) => sum + b.capacity, 0);
  const pct = totalCap > 0 ? Math.round((totalFill / totalCap) * 100) : 0;

  const springs = lvl.basins.filter((b) => b.isSource);
  const totalSpringLevel = springs.reduce((s, b) => s + b.level, 0);
  const totalSpringCap = springs.reduce((s, b) => s + b.capacity, 0);
  const resPct = totalSpringCap > 0 ? Math.round((totalSpringLevel / totalSpringCap) * 100) : 0;

  if (lastHudCache.pct !== pct) {
    lastHudCache.pct = pct;
    document.getElementById("hud-water-fill").style.width = `${pct}%`;
    document.getElementById("hud-water-text").textContent = `${pct}%`;
  }

  const cisternsEl = document.getElementById("hud-cisterns");
  if (cisternsEl) {
    const html = targets
      .map((b, idx) => {
        const bPct = Math.min(100, Math.round((b.level / b.capacity) * 100));
        return `<span class="cistern-chip ${bPct >= 99 ? "is-full" : ""}">C${idx + 1}: ${bPct}%</span>`;
      })
      .join("");
    if (lastHudCache.cisterns !== html) {
      lastHudCache.cisterns = html;
      cisternsEl.innerHTML = html;
    }
  }

  if (lastHudCache.resPct !== resPct) {
    lastHudCache.resPct = resPct;
    document.getElementById("hud-reserve-fill").style.width = `${resPct}%`;
    document.getElementById("hud-reserve-text").textContent = `${resPct}%`;
  }

  const statusEl = document.getElementById("hud-puzzle-status");
  if (statusEl) {
    const anyBlocked = lvl.channels.some((c) => c.blocked);
    const anyFlowing = lvl.channels.some((c) => c.flow > 0.2);
    const nextStatus = pct >= 100
      ? "★ COMPLETE"
      : anyBlocked
      ? "⚠ BLOCKED"
      : anyFlowing
      ? "✓ FLOWING"
      : "⏸ STANDBY";

    if (lastHudCache.status !== nextStatus) {
      lastHudCache.status = nextStatus;
      statusEl.classList.remove("is-flowing", "is-blocked");
      statusEl.textContent = nextStatus;
      if (pct >= 100 || anyFlowing) statusEl.classList.add("is-flowing");
      else if (anyBlocked) statusEl.classList.add("is-blocked");
    }
    sound.setWaterFlowing(anyFlowing && state.mode === "playing");
  }
}

function triggerVictory(remainingSpring) {
  state.mode = "victory";
  sound.stopAmbience();
  const isFinal = state.currentLevelIndex === 4;
  state.celebrationFlash = isFinal ? 1.35 : 1.0;

  if (state.level && state.level.obelisks) {
    state.level.obelisks.forEach((ob) => {
      spawnClickRipple(ob.x, ob.y - ob.height * 0.5, "#ffe07d");
      if (isFinal) spawnClickRipple(ob.x, ob.y - ob.height * 0.8, "#69f5ff");
      for (let i = 0; i < (isFinal ? 24 : 18); i++) {
        spawnEtchSparkle(ob.x, ob.y - 30 - Math.random() * (ob.height - 40));
      }
    });
  }

  const wasAlreadyCompleted = state.starsEarned[state.currentLevelIndex] > 0;
  const stars = remainingSpring >= 32 ? 3 : remainingSpring >= 14 ? 2 : 1;
  state.starsEarned[state.currentLevelIndex] = Math.max(
    state.starsEarned[state.currentLevelIndex],
    stars
  );
  const prevRec = state.bestRecords[state.currentLevelIndex] || { bestReserve: 0, bestTime: 9999 };
  state.bestRecords[state.currentLevelIndex] = {
    bestReserve: Math.max(prevRec.bestReserve, Math.round(remainingSpring)),
    bestTime: Math.min(prevRec.bestTime, Number(state.levelTime.toFixed(1))),
  };
  if (state.currentLevelIndex < 4) {
    state.unlockedLevel = Math.max(state.unlockedLevel, state.currentLevelIndex + 1);
  }
  saveProgress();

  document.getElementById("victory-stars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
  document.getElementById("btn-next-level").style.display = isFinal ? "none" : "inline-flex";

  const restartCampBtn = document.getElementById("btn-restart-campaign");
  const finalSummaryEl = document.getElementById("final-chambers-summary");
  if (isFinal) {
    restartCampBtn.classList.remove("hidden");
    finalSummaryEl.classList.remove("hidden");
    finalSummaryEl.innerHTML = LEVELS.slice(0, 5)
      .map((l, idx) => {
        const s = state.starsEarned[idx] || 0;
        return `<div class="final-summary-row"><span>${l.numeral}. ${l.name}</span><span class="final-summary-stars">${"★".repeat(s) + "☆".repeat(3 - s)}</span></div>`;
      })
      .join("");
  } else {
    restartCampBtn.classList.add("hidden");
    finalSummaryEl.classList.add("hidden");
  }

  const isCitadel = state.currentLevelIndex === 2;
  const isLabyrinth = state.currentLevelIndex === 3;
  document.getElementById("victory-summary").textContent = isFinal
    ? "All Sacred Obelisks blaze across the Eternal Kingdom! You have mastered Archimedes' ancient water engineering!"
    : isCitadel
    ? `The Guardian Citadel yields to your mastery! (${Math.round(remainingSpring)}% spring reserve remaining)`
    : isLabyrinth
    ? `The Shattered Labyrinth is conquered! Level 5 unlocked with ${Math.round(remainingSpring)}% reserve.`
    : `Chamber ${state.level.numeral} awakened with ${Math.round(remainingSpring)}% spring reserve remaining.`;

  const bonusEl = document.getElementById("victory-bonus");
  if (bonusEl && window.PuzzleEngine) {
    const sec = window.PuzzleEngine.evaluateSecondaryObjective(state.level, remainingSpring);
    if (sec) {
      bonusEl.classList.remove("hidden");
      bonusEl.textContent = sec.completed
        ? `✦ Bonus Objective Complete: ${sec.label}`
        : `○ Bonus Objective: ${sec.label}`;
      if (sec.completed && state.currentLevelIndex < 5) {
        state.bonusCompleted[state.currentLevelIndex] = true;
        unlockAchievement("bonus_master");
      }
    } else {
      bonusEl.classList.add("hidden");
    }
  }

  const levelAchIds = [
    "first_flow",
    "master_aqueducts",
    "guardian_strategist",
    "labyrinth_explorer",
    "eternal_architect",
  ];
  if (state.currentLevelIndex < levelAchIds.length) {
    unlockAchievement(levelAchIds[state.currentLevelIndex]);
  }
  saveProgress();

  sound.playVictory();
  setTimeout(() => {
    if (state.mode === "victory") {
      showOverlay("screen-victory");
    }
  }, isFinal ? 850 : 550);
}

function triggerGameOver() {
  state.mode = "gameover";
  sound.stopAmbience();
  sound.playGameOver();
  showOverlay("screen-gameover");
}

let achTimerId = null;
function unlockAchievement(id) {
  if (state.unlockedAchievements.includes(id)) return;
  const ach = ACHIEVEMENTS.find((a) => a.id === id);
  if (!ach) return;
  state.unlockedAchievements.push(id);
  saveProgress();

  const banner = document.getElementById("achievement-banner");
  const titleEl = document.getElementById("ach-title");
  if (banner && titleEl) {
    titleEl.textContent = ach.name;
    banner.classList.remove("hidden");
    clearTimeout(achTimerId);
    achTimerId = setTimeout(() => {
      banner.classList.add("hidden");
    }, 3400);
  }
}

function saveProgress() {
  try {
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        unlockedLevel: state.unlockedLevel,
        starsEarned: state.starsEarned,
        collectedRelics: state.collectedRelics,
        unlockedAchievements: state.unlockedAchievements,
        bonusCompleted: state.bonusCompleted,
        bestRecords: state.bestRecords,
        difficulty: state.difficulty,
        reducedMotion: state.reducedMotion,
        activateAltKeys: state.activateAltKeys,
        soundEnabled: sound.enabled,
        soundVolume: sound.volume,
        ambienceVolume: sound.ambienceVolume,
      })
    );
  } catch (e) {}
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (typeof data.unlockedLevel === "number") {
      state.unlockedLevel = Math.max(0, Math.min(4, data.unlockedLevel));
    }
    if (Array.isArray(data.starsEarned)) {
      data.starsEarned.forEach((s, i) => {
        if (i < state.starsEarned.length) state.starsEarned[i] = s || 0;
      });
    }
    if (Array.isArray(data.collectedRelics)) {
      state.collectedRelics = data.collectedRelics;
    }
    if (Array.isArray(data.unlockedAchievements)) {
      state.unlockedAchievements = data.unlockedAchievements;
    }
    if (Array.isArray(data.bonusCompleted)) {
      state.bonusCompleted = data.bonusCompleted;
    }
    if (data.bestRecords && typeof data.bestRecords === "object") {
      state.bestRecords = data.bestRecords;
    }
    if (data.difficulty && DIFFICULTIES[data.difficulty]) {
      state.difficulty = data.difficulty;
    }
    if (typeof data.reducedMotion === "boolean") {
      state.reducedMotion = data.reducedMotion;
      document.body.classList.toggle("reduced-motion", state.reducedMotion);
    }
    if (typeof data.activateAltKeys === "boolean") {
      state.activateAltKeys = data.activateAltKeys;
    }
    if (typeof data.soundEnabled === "boolean") {
      sound.enabled = data.soundEnabled;
      document.getElementById("sound-state-label").textContent = sound.enabled ? "ON" : "OFF";
      document.getElementById("sound-icon-hud").textContent = sound.enabled ? "🔊" : "🔇";
    }
    if (typeof data.soundVolume === "number") {
      sound.setVolume(data.soundVolume);
      const volSlider = document.getElementById("volume-slider");
      if (volSlider) volSlider.value = Math.round(sound.volume * 100);
    }
    if (typeof data.ambienceVolume === "number") {
      sound.setAmbienceVolume(data.ambienceVolume);
      const ambSlider = document.getElementById("ambience-slider");
      if (ambSlider) ambSlider.value = Math.round(sound.ambienceVolume * 100);
    }
  } catch (e) {}
}

function buildProgressScreen() {
  const statsEl = document.getElementById("progress-stats");
  const gridEl = document.getElementById("achievements-grid");
  if (!statsEl || !gridEl) return;

  const totalStars = state.starsEarned.slice(0, 5).reduce((a, b) => a + b, 0);
  const completedChambers = state.starsEarned.slice(0, 5).filter((s) => s > 0).length;
  const totalBonuses = state.bonusCompleted.slice(0, 5).filter(Boolean).length;

  statsEl.innerHTML = `
    <div class="stat-box"><span class="stat-val">${totalStars}/15</span><span class="stat-lbl">Stars</span></div>
    <div class="stat-box"><span class="stat-val">${completedChambers}/5</span><span class="stat-lbl">Chambers</span></div>
    <div class="stat-box"><span class="stat-val">${state.collectedRelics.length}/5</span><span class="stat-lbl">Relics</span></div>
    <div class="stat-box"><span class="stat-val">${totalBonuses}/5</span><span class="stat-lbl">Bonuses</span></div>
  `;

  gridEl.innerHTML = "";
  ACHIEVEMENTS.forEach((ach) => {
    const unlocked = state.unlockedAchievements.includes(ach.id);
    const card = document.createElement("div");
    card.className = "gallery-card" + (unlocked ? "" : " is-locked");
    card.innerHTML = `
      <span class="gallery-icon">${unlocked ? ach.icon : "🔒"}</span>
      <div class="gallery-info">
        <strong>${ach.name}</strong>
        <p>${ach.desc}</p>
      </div>
    `;
    gridEl.appendChild(card);
  });
}

function buildGallery() {
  const grid = document.getElementById("gallery-grid");
  if (!grid) return;
  grid.innerHTML = "";
  RELICS.forEach((r) => {
    const found = state.collectedRelics.includes(r.id);
    const card = document.createElement("div");
    card.className = "gallery-card" + (found ? "" : " is-locked");
    card.innerHTML = `
      <span class="gallery-icon">${found ? r.icon : "?"}</span>
      <div class="gallery-info">
        <strong>${found ? r.name : "Undiscovered Relic"} (${r.chamber})</strong>
        <p>${found ? r.lore : "Inspect glowing glyphs etched into the temple pillars to uncover this secret."}</p>
      </div>
    `;
    grid.appendChild(card);
  });
}

function buildLevelGrid() {
  const grid = document.getElementById("level-grid");
  grid.innerHTML = "";
  const difficulties = ["Beginner", "Intermediate", "Challenging", "Hard", "Master", "Sandbox"];

  LEVELS.forEach((lvl, idx) => {
    const isDemo = lvl.numeral === "DEMO";
    const isLocked = !isDemo && idx > state.unlockedLevel;
    const stars = state.starsEarned[idx];
    const diffLabel = difficulties[idx] || "Challenge";
    const rec = state.bestRecords[idx];
    const recText = rec ? ` • Best: ${rec.bestReserve}% (${rec.bestTime}s)` : "";
    const statusText = isLocked
      ? "🔒 Locked"
      : stars > 0
      ? `✓ Completed${recText}`
      : "Unlocked";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "level-card" + (isLocked ? " is-locked" : "");
    btn.disabled = isLocked;
    btn.innerHTML = `
      <div class="level-card-art art-${lvl.themeKey}"></div>
      <div class="level-card-top">
        <span class="level-card-num">Chamber ${lvl.numeral}</span>
        <span class="difficulty-badge">${diffLabel}</span>
      </div>
      <div class="level-card-name">${lvl.name}</div>
      <div class="level-card-obj">${lvl.objective}</div>
      <div class="level-card-meta">
        <span class="level-card-stars">${"★".repeat(stars) + "☆".repeat(3 - stars)}</span>
        <span class="level-status">${statusText}</span>
      </div>
    `;
    if (!isLocked) {
      btn.addEventListener("click", () => {
        sound.playClick();
        transitionTo(() => {
          showOverlay(null);
          loadLevel(idx, true);
        });
      });
    }
    grid.appendChild(btn);
  });
}

function toggleSound() {
  sound.enabled = !sound.enabled;
  sound.setVolume(sound.volume);
  if (!sound.enabled) {
    sound.stopAmbience();
  } else if (state.mode === "playing" && state.level) {
    sound.startAmbience(state.level.themeKey);
  }
  document.getElementById("sound-state-label").textContent = sound.enabled ? "ON" : "OFF";
  document.getElementById("sound-icon-hud").textContent = sound.enabled ? "🔊" : "🔇";
  saveProgress();
  if (sound.enabled) sound.playClick();
}

function finishIntro() {
  if (state.mode !== "intro") return;
  sound.playClick();
  transitionTo(() => {
    state.mode = "title";
    showOverlay("screen-title");
  });
}

function bindUIEvents() {
  const canvas = document.getElementById("game-canvas");
  canvas.addEventListener("click", handleCanvasClick);
  canvas.addEventListener("mousemove", handleCanvasMove);
  window.addEventListener("keydown", handleKeyDown);

  document.getElementById("btn-intro-begin").addEventListener("click", finishIntro);
  document.getElementById("btn-intro-skip").addEventListener("click", finishIntro);

  document.getElementById("btn-start").addEventListener("click", () => {
    sound.playClick();
    transitionTo(() => {
      showOverlay(null);
      loadLevel(0, true);
    });
  });

  document.getElementById("btn-levels").addEventListener("click", () => {
    sound.playClick();
    buildLevelGrid();
    showOverlay("screen-levels");
  });

  document.getElementById("btn-tutorial").addEventListener("click", () => {
    sound.playClick();
    startTutorial();
  });

  document.getElementById("btn-tut-prev").addEventListener("click", () => {
    sound.playClick();
    if (state.tutorialStep > 0) {
      state.tutorialStep -= 1;
      updateTutorialUI();
    }
  });

  document.getElementById("btn-tut-next").addEventListener("click", () => {
    sound.playClick();
    if (state.tutorialStep < TUTORIAL_STEPS.length - 1) {
      state.tutorialStep += 1;
      updateTutorialUI();
    }
  });

  document.getElementById("btn-tut-finish").addEventListener("click", () => {
    sound.playClick();
    endTutorial();
    showFeedback("Tutorial complete — awaken the Obelisk!");
  });

  document.getElementById("btn-tut-skip").addEventListener("click", () => {
    sound.playClick();
    endTutorial();
  });

  document.getElementById("btn-levels-back").addEventListener("click", () => {
    sound.playClick();
    showOverlay("screen-title");
  });

  document.getElementById("btn-gallery").addEventListener("click", () => {
    sound.playClick();
    buildGallery();
    showOverlay("screen-gallery");
  });

  document.getElementById("btn-gallery-back").addEventListener("click", () => {
    sound.playClick();
    showOverlay("screen-title");
  });

  document.getElementById("btn-progress").addEventListener("click", () => {
    sound.playClick();
    buildProgressScreen();
    showOverlay("screen-progress");
  });

  document.getElementById("btn-progress-back").addEventListener("click", () => {
    sound.playClick();
    showOverlay("screen-title");
  });

  document.getElementById("btn-instructions").addEventListener("click", () => {
    sound.playClick();
    showOverlay("screen-instructions");
  });

  document.getElementById("btn-instructions-back").addEventListener("click", () => {
    sound.playClick();
    showOverlay("screen-title");
  });

  document.getElementById("btn-settings").addEventListener("click", () => {
    sound.playClick();
    state.settingsReturnScreen = "screen-title";
    showOverlay("screen-settings");
  });

  document.getElementById("btn-pause-settings").addEventListener("click", () => {
    sound.playClick();
    state.settingsReturnScreen = "screen-pause";
    showOverlay("screen-settings");
  });

  document.getElementById("btn-settings-sound").addEventListener("click", toggleSound);

  document.getElementById("ambience-slider").addEventListener("input", (e) => {
    sound.setAmbienceVolume(Number(e.target.value) / 100);
    saveProgress();
  });

  document.getElementById("volume-slider").addEventListener("input", (e) => {
    sound.setVolume(Number(e.target.value) / 100);
    saveProgress();
  });

  document.getElementById("btn-settings-fullscreen").addEventListener("click", () => {
    sound.playClick();
    const el = document.getElementById("game-container") || document.documentElement;
    if (!document.fullscreenEnabled && !el.requestFullscreen) {
      showFeedback("Fullscreen is not supported by this browser.");
      return;
    }
    if (!document.fullscreenElement) {
      el.requestFullscreen().catch(() => {
        showFeedback("Fullscreen request was blocked by the browser.");
      });
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  document.addEventListener("fullscreenchange", () => {
    const lbl = document.getElementById("fullscreen-state-label");
    if (lbl) lbl.textContent = document.fullscreenElement ? "ON" : "OFF";
  });

  document.getElementById("btn-settings-particles").addEventListener("click", () => {
    sound.playClick();
    state.highParticles = !state.highParticles;
    document.getElementById("particles-state-label").textContent = state.highParticles ? "HIGH" : "LOW";
  });

  let pendingConfirmAction = null;
  let confirmPrevMode = null;
  function askConfirm(title, message, onConfirm) {
    confirmPrevMode = state.mode;
    if (state.mode === "playing") {
      state.mode = "paused";
      sound.stopAmbience();
    }
    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-message").textContent = message;
    pendingConfirmAction = onConfirm;
    showOverlay("screen-confirm");
  }

  document.getElementById("btn-confirm-yes").addEventListener("click", () => {
    sound.playClick();
    const fn = pendingConfirmAction;
    pendingConfirmAction = null;
    confirmPrevMode = null;
    showOverlay(null);
    if (fn) fn();
  });

  document.getElementById("btn-confirm-no").addEventListener("click", () => {
    sound.playClick();
    pendingConfirmAction = null;
    const prev = confirmPrevMode;
    confirmPrevMode = null;
    if (prev === "playing") {
      state.mode = "playing";
      if (state.level) sound.startAmbience(state.level.themeKey);
      showOverlay(null);
    } else if (prev === "paused") {
      showOverlay("screen-pause");
    } else {
      showOverlay("screen-settings");
    }
  });

  document.getElementById("btn-settings-difficulty").addEventListener("click", () => {
    sound.playClick();
    const order = ["explorer", "adventurer", "master"];
    const next = order[(order.indexOf(state.difficulty) + 1) % order.length];
    state.difficulty = next;
    document.getElementById("difficulty-state-label").textContent = DIFFICULTIES[next].label;
    saveProgress();
  });

  document.getElementById("btn-settings-motion").addEventListener("click", () => {
    sound.playClick();
    state.reducedMotion = !state.reducedMotion;
    document.body.classList.toggle("reduced-motion", state.reducedMotion);
    document.getElementById("motion-state-label").textContent = state.reducedMotion ? "ON" : "OFF";
    saveProgress();
  });

  document.getElementById("btn-settings-keys").addEventListener("click", () => {
    sound.playClick();
    state.activateAltKeys = !state.activateAltKeys;
    document.getElementById("keys-state-label").textContent = state.activateAltKeys ? "F / ENTER" : "SPACE / E";
    saveProgress();
  });

  document.getElementById("btn-settings-reset").addEventListener("click", () => {
    sound.playClick();
    askConfirm(
      "Reset Campaign Progress?",
      "This will clear unlocked chambers, stars, relics, achievements, and best records.",
      () => {
        state.unlockedLevel = 0;
        state.starsEarned = Array(LEVELS.length).fill(0);
        state.collectedRelics = [];
        state.unlockedAchievements = [];
        state.bonusCompleted = Array(5).fill(false);
        state.bestRecords = {};
        saveProgress();
        showOverlay("screen-settings");
        showFeedback("Campaign progress reset.");
      }
    );
  });

  document.getElementById("btn-settings-reset-prefs").addEventListener("click", () => {
    sound.playClick();
    askConfirm(
      "Reset All Settings?",
      "Restore default difficulty, audio volumes, particles, motion, and key bindings.",
      () => {
        state.difficulty = "adventurer";
        state.highParticles = true;
        state.reducedMotion = false;
        state.activateAltKeys = false;
        sound.enabled = true;
        sound.setVolume(0.8);
        sound.setAmbienceVolume(0.8);
        document.body.classList.remove("reduced-motion");
        document.getElementById("difficulty-state-label").textContent = "ADVENTURER";
        document.getElementById("particles-state-label").textContent = "HIGH";
        document.getElementById("motion-state-label").textContent = "OFF";
        document.getElementById("keys-state-label").textContent = "SPACE / E";
        document.getElementById("sound-state-label").textContent = "ON";
        document.getElementById("sound-icon-hud").textContent = "🔊";
        document.getElementById("volume-slider").value = 80;
        document.getElementById("ambience-slider").value = 80;
        saveProgress();
        showOverlay("screen-settings");
        showFeedback("Settings restored to defaults.");
      }
    );
  });

  document.getElementById("btn-settings-back").addEventListener("click", () => {
    sound.playClick();
    showOverlay(state.settingsReturnScreen || "screen-title");
  });

  document.getElementById("btn-hud-sound").addEventListener("click", toggleSound);

  document.getElementById("btn-hud-hint").addEventListener("click", () => {
    if (state.mode !== "playing" || !state.level) return;
    sound.playClick();
    const hint = window.PuzzleEngine
      ? window.PuzzleEngine.getContextualHint(state.level)
      : state.level.hint || state.level.objective;
    showFeedback(`Hint: ${hint}`);
  });

  document.getElementById("btn-hud-pause").addEventListener("click", () => {
    if (state.mode !== "playing") return;
    sound.playClick();
    state.mode = "paused";
    sound.stopAmbience();
    showOverlay("screen-pause");
  });

  document.getElementById("btn-pause-resume").addEventListener("click", () => {
    sound.playClick();
    state.mode = "playing";
    if (state.level) sound.startAmbience(state.level.themeKey);
    showOverlay(null);
  });

  document.getElementById("btn-pause-restart").addEventListener("click", () => {
    sound.playClick();
    askConfirm("Restart Chamber?", "All current water progress in this chamber will reset.", () => {
      transitionTo(() => {
        loadLevel(state.currentLevelIndex, true);
      });
    });
  });

  document.getElementById("btn-hud-restart").addEventListener("click", () => {
    sound.playClick();
    askConfirm("Restart Chamber?", "All current water progress in this chamber will reset.", () => {
      transitionTo(() => {
        loadLevel(state.currentLevelIndex, true);
      });
    });
  });

  const goMenu = () => {
    sound.playClick();
    transitionTo(() => {
      state.mode = "title";
      state.tutorialActive = false;
      updateTutorialUI();
      sound.stopAmbience();
      document.getElementById("hud-bar").classList.add("hidden");
      document.getElementById("control-panel").classList.add("hidden");
      document.getElementById("objective-toast").classList.add("hidden");
      document.getElementById("level-intro-banner").classList.add("hidden");
      document.getElementById("feedback-toast").classList.add("hidden");
      document.getElementById("achievement-banner").classList.add("hidden");
      loadLevel(0, false);
      showOverlay("screen-title");
    });
  };

  document.getElementById("btn-hud-menu").addEventListener("click", goMenu);
  document.getElementById("btn-pause-menu").addEventListener("click", goMenu);
  document.getElementById("btn-victory-menu").addEventListener("click", goMenu);
  document.getElementById("btn-gameover-menu").addEventListener("click", goMenu);

  document.getElementById("btn-next-level").addEventListener("click", () => {
    sound.playClick();
    const next = Math.min(LEVELS.length - 1, state.currentLevelIndex + 1);
    transitionTo(() => {
      showOverlay(null);
      loadLevel(next, true);
    });
  });

  document.getElementById("btn-restart-campaign").addEventListener("click", () => {
    sound.playClick();
    transitionTo(() => {
      showOverlay(null);
      loadLevel(0, true);
    });
  });

  document.getElementById("btn-victory-replay").addEventListener("click", () => {
    sound.playClick();
    transitionTo(() => {
      showOverlay(null);
      loadLevel(state.currentLevelIndex, true);
    });
  });

  document.getElementById("btn-retry").addEventListener("click", () => {
    sound.playClick();
    transitionTo(() => {
      showOverlay(null);
      loadLevel(state.currentLevelIndex, true);
    });
  });

  document.getElementById("btn-gameover-levels").addEventListener("click", () => {
    sound.playClick();
    buildLevelGrid();
    showOverlay("screen-levels");
  });
}

/* =========================================================
   9. Main Game Loop & Initialization
   ========================================================= */
function setupCanvas() {
  const canvas = document.getElementById("game-canvas");
  if (!canvas) return null;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.dpr = dpr;

  if (canvas.width !== CANVAS_W * dpr || canvas.height !== CANVAS_H * dpr) {
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;
  }

  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
  }
  return ctx;
}

function update(dt) {
  state.time += dt;
  // Smooth parallax easing (gentle drift during intro, disabled when Reduced Motion is active)
  if (state.reducedMotion) {
    state.parallax.x = 0;
  } else if (state.mode === "intro") {
    state.parallax.x = Math.sin(state.time * 0.45) * 14;
  } else {
    state.parallax.x += (state.parallax.targetX - state.parallax.x) * Math.min(1, dt * 4);
  }

  if (state.mode === GAME_STATES.PLAYING) {
    updateSimulation(dt);
  }
  if (state.mode !== GAME_STATES.PAUSED) {
    updateLivingWorld(dt);
  }
}

let cachedCtx = null;

function render() {
  if (!cachedCtx) {
    const canvas = document.getElementById("game-canvas");
    if (!canvas) return;
    cachedCtx = canvas.getContext("2d");
    if (!cachedCtx) return;
  }

  cachedCtx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  cachedCtx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  renderScene(cachedCtx);
}

function gameLoop(timestamp) {
  if (!state.lastTimestamp) state.lastTimestamp = timestamp;
  const rawDt = (timestamp - state.lastTimestamp) / 1000;
  const dt = Math.min(0.05, rawDt);
  state.lastTimestamp = timestamp;

  // Automatic reduced-effects fallback if sustained low FPS is detected
  if (state.highParticles && rawDt > 0.042 && rawDt < 0.5) {
    state.slowFrames = (state.slowFrames || 0) + 1;
    if (state.slowFrames > 25) {
      state.highParticles = false;
      const pLbl = document.getElementById("particles-state-label");
      if (pLbl) pLbl.textContent = "AUTO-LOW";
    }
  } else {
    state.slowFrames = 0;
  }

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

let resizeTimerId = null;

function init() {
  if (state.initialized) return;
  state.initialized = true;

  cachedCtx = setupCanvas();
  if (!cachedCtx) return;

  window.addEventListener("resize", () => {
    clearTimeout(resizeTimerId);
    resizeTimerId = setTimeout(() => {
      cachedCtx = setupCanvas();
    }, 120);
  });
  loadProgress();
  document.getElementById("difficulty-state-label").textContent = DIFFICULTIES[state.difficulty].label;
  document.getElementById("motion-state-label").textContent = state.reducedMotion ? "ON" : "OFF";
  document.getElementById("keys-state-label").textContent = state.activateAltKeys ? "F / ENTER" : "SPACE / E";
  initLivingWorld();
  loadLevel(4, false);
  bindUIEvents();
  requestAnimationFrame(gameLoop);
}

document.addEventListener("DOMContentLoaded", init);
