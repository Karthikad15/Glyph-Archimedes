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
    this.sfxGain = null;
    this.ambienceMasterGain = null;
    this.ambienceOsc = null;
    this.ambienceGain = null;
    this.waterGain = null;
    this.lastPlayed = {};
  }

  canPlay(key, minGapMs = 60) {
    const now = performance.now();
    if (this.lastPlayed[key] && now - this.lastPlayed[key] < minGapMs) return false;
    this.lastPlayed[key] = now;
    return true;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? 1 : 0;
        this.masterGain.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.volume;
        this.sfxGain.connect(this.masterGain);

        this.ambienceMasterGain = this.ctx.createGain();
        this.ambienceMasterGain.gain.value = this.ambienceVolume;
        this.ambienceMasterGain.connect(this.masterGain);
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? 1 : 0, this.ctx.currentTime, 0.05);
    }
  }

  setAmbienceVolume(val) {
    this.ambienceVolume = Math.max(0, Math.min(1, val));
    if (this.ambienceMasterGain && this.ctx) {
      this.ambienceMasterGain.gain.setTargetAtTime(this.ambienceVolume, this.ctx.currentTime, 0.08);
    }
  }

  startAmbience(themeKey) {
    const ctx = this.ensureContext();
    if (!ctx || !this.ambienceMasterGain) return;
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
      this.ambienceGain.connect(this.ambienceMasterGain);
      this.ambienceOsc.start();
    }
    this.ambienceOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.25);
    this.ambienceGain.gain.setTargetAtTime(0.024, ctx.currentTime, 0.4);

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
      this.waterGain.connect(this.ambienceMasterGain);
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
    if (!ctx || !this.sfxGain) return;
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
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playHover() {
    if (!this.ctx || !this.canPlay("hover", 120)) return;
    this.playTone(760, 0.035, "sine", 0.02, 880);
  }

  playTransition() {
    if (!this.canPlay("transition", 150)) return;
    this.playTone(280, 0.28, "sine", 0.05, 520);
  }

  playClick() {
    if (!this.canPlay("click", 45)) return;
    this.playTone(420, 0.08, "triangle", 0.07, 260);
  }

  playGate(open) {
    this.playTone(open ? 140 : 210, 0.22, "triangle", 0.06, open ? 240 : 110);
  }

  playPressurePlate() {
    this.playTone(330, 0.25, "sine", 0.07, 495);
  }

  playFinalAwakening() {
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      setTimeout(() => this.playTone(f, 0.65, "triangle", 0.08), i * 110);
    });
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

  playOpeningCinematic() {
    if (!this.canPlay("opening_cine", 3500)) return;
    const notes = [196, 246.94, 293.66, 392, 493.88, 587.33];
    notes.forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.9, "triangle", 0.055), idx * 240);
    });
  }

  playLevelTransition(levelIndex) {
    if (!this.canPlay(`lvl_trans_${levelIndex}`, 800)) return;
    const motifs = [
      [293.66, 369.99, 440],
      [329.63, 415.3, 493.88],
      [220, 293.66, 392],
      [246.94, 311.13, 415.3],
      [261.63, 392, 523.25, 659.25],
    ];
    const seq = motifs[levelIndex] || motifs[0];
    seq.forEach((f, idx) => {
      setTimeout(() => this.playTone(f, 0.45, "triangle", 0.06), idx * 120);
    });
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
    objective: "Activate Screws 1 & 2 and clear both Sand Piles (upper & lower-right) to fill the Obelisk Well!",
    secondaryObjective: { type: "reserve", minReserve: 18, label: "Preserve ≥ 18% Spring Reserve" },
    hint: "Turn on Screw 1 to fill the middle reservoir, click both Sand Piles to clear the upper & lower-right pipes, then turn on Screw 2!",
    evaporationRate: 1.2,
    platforms: [
      { x: 20, y: 462, w: 920, h: 78, style: "floor" },
      { x: 330, y: 326, w: 205, h: 32, style: "ledge" },
      { x: 545, y: 205, w: 350, h: 32, style: "ledge" },
      { x: 75, y: 145, w: 34, h: 317, style: "pillar" },
      { x: 605, y: 237, w: 34, h: 225, style: "pillar" },
      { x: 862, y: 135, w: 36, h: 327, style: "pillar" },
    ],
    braziers: [
      { x: 92, y: 139 },
      { x: 880, y: 129 },
    ],
    basins: [
      { id: "spring", x: 45, y: 388, w: 200, h: 74, level: 100, capacity: 100, isSource: true },
      { id: "mid_pool", x: 365, y: 268, w: 135, h: 58, level: 0, capacity: 60 },
      { id: "ob1_basin", x: 685, y: 384, w: 170, h: 78, level: 0, capacity: 70, isTarget: true },
    ],
    pumps: [
      {
        id: "p1",
        key: "1",
        x1: 272,
        y1: 424,
        x2: 350,
        y2: 264,
        fromBasin: "spring",
        toChannel: "ch1",
        rate: 18,
        active: false,
      },
      {
        id: "p2",
        key: "2",
        x1: 472,
        y1: 294,
        x2: 585,
        y2: 196,
        fromBasin: "mid_pool",
        toChannel: "ch2",
        rate: 18,
        active: false,
        requiresBasin: { basinId: "mid_pool", minLevel: 4, label: "Mid Basin" },
      },
    ],
    diverters: [],
    sandBlockages: [
      { id: "sb1", x: 665, y: 196, hp: 1, cleared: false, clearAnim: 0 },
      { id: "sb2", x: 770, y: 335, hp: 1, cleared: false, clearAnim: 0 },
    ],
    secretRunes: [
      {
        id: "sr_oasis",
        x: 92,
        y: 230,
        glyph: "𓏤",
        relicId: "tablet",
        rewardReserve: 10,
        storyClue: "Inscription: “Before the sands rose, two bronze screws lifted the oasis into the sky.”",
        discoveryText: "✦ Hidden Inscription Found: Tablet of Archimedes (+10% Spring Reserve!)",
        unlocked: false,
      },
    ],
    channels: [
      {
        id: "ch1",
        points: [
          { x: 350, y: 264 },
          { x: 428, y: 264 },
          { x: 428, y: 274 },
        ],
        toBasin: "mid_pool",
        flow: 0,
      },
      {
        id: "ch2",
        blockageId: "sb1",
        points: [
          { x: 585, y: 196 },
          { x: 770, y: 196 },
        ],
        toChannel: "ch3",
        flow: 0,
      },
      {
        id: "ch3",
        blockageId: "sb2",
        points: [
          { x: 770, y: 196 },
          { x: 770, y: 388 },
        ],
        toBasin: "ob1_basin",
        flow: 0,
      },
    ],
    obelisks: [
      { id: "ob1", x: 770, y: 384, width: 54, height: 186, basinId: "ob1_basin", symbols: ["☥", "☀", "𓂀", "◈", "△"] },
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
        requiresBasin: { basinId: "mid_pool", minLevel: 4, label: "Mid Basin" },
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
    secretChambers: [
      { id: "sc_aqueduct", runeId: "sr_aqueduct", x: 965, y: 255, w: 54, h: 72, treasureIcon: "◈" },
    ],
    secretRunes: [
      {
        id: "sr_aqueduct",
        x: 901,
        y: 255,
        glyph: "◈",
        relicId: "scarab",
        rewardReserve: 10,
        storyClue: "Inscription: “Royal engineers sealed the Golden Scarab behind the eastern aqueduct colonnade.”",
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
          { x: 472, y: 174 },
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
        requiresBasin: { basinId: "mid_left", minLevel: 6, label: "Left Mid Basin" },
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
        requiresBasin: { basinId: "mid_right", minLevel: 6, label: "Right Mid Basin" },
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
        requiresBasin: { basinId: "ob1_basin", minLevel: 20, label: "West Obelisk (45%)" },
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
        requiresBasin: { basinId: "ob1_basin", minLevel: 20, label: "West Obelisk (45%)" },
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
    secretChambers: [
      { id: "sc_labyrinth", runeId: "sr1", x: 985, y: 250, w: 56, h: 74, treasureIcon: "☥" },
    ],
    secretRunes: [
      {
        id: "sr1",
        x: 917,
        y: 250,
        glyph: "◈",
        channelId: "ch_secret",
        relicId: "chalice",
        storyClue: "Inscription: “When the cataclysm struck, the hidden aquifer preserved the Lotus Chalice.”",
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
        leakRate: 0.14,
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
        requiresBasin: { basinId: "ob1_basin", minLevel: 20, label: "Solar Obelisk (45%)" },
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
        requiresBasin: { basinId: "ob1_basin", minLevel: 20, label: "Solar Obelisk (45%)" },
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
    secretChambers: [
      { id: "sc_eternal", runeId: "sr_eternal", x: 112, y: 245, w: 56, h: 74, treasureIcon: "✦" },
    ],
    secretRunes: [
      {
        id: "sr_eternal",
        x: 52,
        y: 245,
        glyph: "✦",
        relicId: "sundisc",
        rewardReserve: 12,
        storyClue: "Inscription: “Solar, Lunar, and Eternal waters converge when the Sun-Disc wakes.”",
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
        leakRate: 0.14,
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
        leakRate: 0.14,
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
        requiresBasin: { basinId: "mid_pool", minLevel: 4, label: "Mid Basin" },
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
  master: { label: "MASTER", evapMult: 1.0, stuckThreshold: 999 },
};

const LEVEL_CHALLENGES = [
  {
    levelIndex: 0,
    title: "Oasis Speed Flow",
    goalText: "Complete Chamber I in ≤ 22s with ≥ 40% reserve",
    maxTime: 22,
    minReserve: 40,
  },
  {
    levelIndex: 1,
    title: "Pure Royal Aqueduct",
    goalText: "Complete Chamber II in ≤ 30s with ≥ 35% reserve",
    maxTime: 30,
    minReserve: 35,
  },
  {
    levelIndex: 2,
    title: "Sentinel Mastery",
    goalText: "Complete Chamber III in ≤ 36s with ≥ 35% reserve",
    maxTime: 36,
    minReserve: 35,
  },
  {
    levelIndex: 3,
    title: "Labyrinth Pathfinder",
    goalText: "Complete Chamber IV in ≤ 48s with ≥ 30% reserve",
    maxTime: 48,
    minReserve: 30,
  },
  {
    levelIndex: 4,
    title: "Eternal Grandmaster",
    goalText: "Complete Chamber V in ≤ 60s with ≥ 28% reserve",
    maxTime: 60,
    minReserve: 28,
  },
];

const LEVEL_STORIES = [
  {
    emblem: "☥",
    chapter: "CHAPTER I — FORGOTTEN OASIS",
    inscription: "“Where the waters sleep, the sandstone remembers.”",
    body: "The outer oasis has lain dry for centuries beneath drifting golden dunes. Awaken the first bronze Archimedes Screws to lift the trapped spring water and ignite the courtyard Obelisk.",
  },
  {
    emblem: "◈",
    chapter: "CHAPTER II — GOLDEN AQUEDUCTS",
    inscription: "“Two rivers of light once crowned the elevated city.”",
    body: "You enter the grand elevated aqueduct network that once nourished the entire kingdom. Master the directional sluice gates and timed channels to feed both sacred cisterns.",
  },
  {
    emblem: "𓂀",
    chapter: "CHAPTER III — GUARDIAN CITADEL",
    inscription: "“Bronze sentinels keep watch over the royal springs.”",
    body: "Ancient automaton Guardians still patrol these fortress terraces, halting any mechanism caught in their gaze. Time your screw activations and trigger the pressure plates to unlock the citadel.",
  },
  {
    emblem: "△",
    chapter: "CHAPTER IV — SHATTERED LABYRINTH",
    inscription: "“The great tremor broke the bridges, yet the deep springs endure.”",
    body: "A forgotten cataclysm fractured these subterranean halls, leaving broken bridges and sand-choked conduits. Coordinate both springs across the moving ruins to restore the flow.",
  },
  {
    emblem: "✦",
    chapter: "CHAPTER V — THE ETERNAL OBELISK",
    inscription: "“Solar, Lunar, and Eternal waters unite to awaken the sky.”",
    body: "At the heart of the celestial temple stands the Eternal Obelisk—a beacon built to harmonize the kingdom's waters with the stars. Unite all six screws and awaken the lost civilization!",
  },
];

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
  discoveredSecrets: [],
  unlockedAchievements: [],
  bonusCompleted: Array(5).fill(false),
  challengeMedals: Array(5).fill(false),
  activeChallenge: null,
  bestRecords: {},
  difficulty: "adventurer",
  reducedMotion: false,
  activateAltKeys: false,
  tutorialActive: false,
  tutorialStep: 0,
  settingsReturnScreen: "screen-title",
  finale: { active: false, timer: 0, duration: 4.4 },
  pointer: { x: -999, y: -999 },
  worldActivity: 0,
  seenStories: [],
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
  energyPulses: [],
  cameraFocus: { offsetX: 0, timer: 0, zoom: 1, targetZoom: 1 },
  opening: { timer: 0, scene: 1, titleShown: false, audioStarted: false },
  showcase: { active: false, slideIndex: 0, paused: false, targetX: null, targetY: null, targetRadius: 58, envIndex: 4 },
  levelTransition: { active: false, levelIndex: 0, timer: 0, duration: 2.9 },
  worldEvents: {
    windIntensity: 0.35,
    sandstormAlpha: 0,
    sandstormActive: false,
    energyWaveTimer: 0,
    gateMilestoneTriggered: false,
  },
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

function spawnSandBurst(x, y) {
  for (let i = 0; i < 12; i++) {
    if (state.etchParticles.length > 100) break;
    state.etchParticles.push({
      x: x + (Math.random() - 0.5) * 22,
      y: y + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 75,
      vy: -35 - Math.random() * 55,
      gravity: 220,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      r: 1.8 + Math.random() * 2.4,
      color: Math.random() > 0.3 ? "#f0bd6b" : "#ffe29a",
    });
  }
}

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

function renderMidground(ctx, theme, themeKey) {
  window.WorldRenderer.renderMidground(ctx, theme, state, themeKey);
}

function renderForeground(ctx, lvl, theme) {
  if (!lvl) return;
  drawTemplePlatforms(ctx, lvl, theme);
  drawHangingVinesAndBraziers(ctx, lvl, theme);
  drawReactiveCrystals(ctx, lvl, theme);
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

const OPENING_SCENES = [
  {
    scene: 1,
    start: 0,
    eyebrow: "SCENE I · THE CELESTIAL SKY",
    caption: "Beneath a velvet canopy of ancient stars, a forgotten realm stirs...",
  },
  {
    scene: 2,
    start: 4.5,
    eyebrow: "SCENE II · THE ANCIENT KINGDOM",
    caption: "Golden sandstone palaces, floating isles, and turquoise aqueducts gleam in the moonlight.",
  },
  {
    scene: 3,
    start: 9.5,
    eyebrow: "SCENE III · THE ETERNAL OBELISK",
    caption: "At the kingdom's heart, the Eternal Obelisk awakens as sacred energy surges skyward.",
  },
];

function jumpToOpeningTitle() {
  if (state.mode !== "intro") return;
  state.opening.timer = 14.5;
  state.opening.scene = 4;
  if (!state.opening.titleShown) {
    state.opening.titleShown = true;
    const cap = document.getElementById("intro-caption-wrap");
    const rev = document.getElementById("intro-title-reveal");
    if (cap) cap.classList.add("is-hidden");
    if (rev) rev.classList.remove("hidden");
  }
}

function updateOpeningCinematic(dt) {
  const op = state.opening;
  op.timer += dt;

  let targetScene = 1;
  if (op.timer >= 14.5) targetScene = 4;
  else if (op.timer >= 9.5) targetScene = 3;
  else if (op.timer >= 4.5) targetScene = 2;

  if (targetScene !== op.scene) {
    op.scene = targetScene;
    const cap = document.getElementById("intro-caption-wrap");
    const rev = document.getElementById("intro-title-reveal");
    if (targetScene <= 3) {
      const meta = OPENING_SCENES[targetScene - 1];
      const eyeEl = document.getElementById("intro-scene-eyebrow");
      const textEl = document.getElementById("intro-scene-caption");
      if (eyeEl) eyeEl.textContent = meta.eyebrow;
      if (textEl) textEl.textContent = meta.caption;
      if (cap) cap.classList.remove("is-hidden");
    } else {
      op.titleShown = true;
      if (cap) cap.classList.add("is-hidden");
      if (rev) rev.classList.remove("hidden");
    }
  }
}

function renderOpeningCinematic(ctx) {
  const t = state.opening.timer;
  const rm = state.reducedMotion;
  const skyTilt = rm ? 1 : Math.min(1, t / 6.5);
  const kingdomReveal = rm ? 1 : Math.max(0, Math.min(1, (t - 2.4) / 4.2));
  const obeliskFocus = rm ? 1 : Math.max(0, Math.min(1, (t - 9.0) / 3.5));
  const runeGlow = rm ? 1 : Math.max(0, Math.min(1, (t - 9.8) / 3.6));
  const camX = rm ? 0 : Math.sin(t * 0.35) * 16 * (1 - obeliskFocus * 0.5);
  const camZoom = rm ? 1 : 1 + obeliskFocus * 0.08;

  ctx.save();
  ctx.translate(CANVAS_W / 2, CANVAS_H / 2);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);

  // 1. Celestial Sky (Midnight Blue -> Royal Purple -> Twilight Gold Horizon)
  const skyGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  skyGrad.addColorStop(0, "#04071a");
  skyGrad.addColorStop(0.42, "#131442");
  skyGrad.addColorStop(0.76, "#2c1b58");
  skyGrad.addColorStop(1, kingdomReveal > 0.1 ? "#4b2c4e" : "#151238");
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Glowing Nebula Clouds
  const nebX = 290 - camX * 0.2;
  const nebY = 145 - skyTilt * 35;
  const neb1 = ctx.createRadialGradient(nebX, nebY, 10, nebX, nebY, 260);
  neb1.addColorStop(0, "rgba(130, 82, 225, 0.28)");
  neb1.addColorStop(0.55, "rgba(62, 185, 235, 0.12)");
  neb1.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = neb1;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  const neb2 = ctx.createRadialGradient(840 - camX * 0.25, 130 - skyTilt * 28, 10, 840 - camX * 0.25, 130 - skyTilt * 28, 220);
  neb2.addColorStop(0, "rgba(92, 220, 255, 0.2)");
  neb2.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = neb2;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Twinkling Stars
  state.stars.forEach((s, idx) => {
    const twinkle = 0.45 + 0.55 * Math.sin(state.time * s.speed + s.phase);
    const sx = ((s.x - camX * 0.12 + CANVAS_W) % CANVAS_W);
    const sy = s.y * 0.72 - skyTilt * 22 + (idx % 3) * 8;
    if (sy < 0 || sy > CANVAS_H * 0.78) return;
    ctx.fillStyle = idx % 7 === 0
      ? `rgba(145, 245, 255, ${twinkle * 0.9})`
      : `rgba(255, 238, 195, ${twinkle * 0.85})`;
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
    ctx.fill();
  });

  // Mysterious Celestial Moon
  const moonX = 835 - camX * 0.18;
  const moonY = 128 - skyTilt * 28;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 18, moonX, moonY, 130);
  moonGlow.addColorStop(0, "rgba(215, 245, 255, 0.48)");
  moonGlow.addColorStop(0.45, "rgba(130, 175, 255, 0.18)");
  moonGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(moonX, moonY, 130, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f4f1de";
  ctx.beginPath();
  ctx.arc(moonX, moonY, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(180, 195, 225, 0.35)";
  ctx.beginPath();
  ctx.arc(moonX - 10, moonY - 7, 9, 0, Math.PI * 2);
  ctx.arc(moonX + 14, moonY + 10, 6, 0, Math.PI * 2);
  ctx.fill();

  // Glowing Celestial Clouds
  state.clouds.forEach((c, idx) => {
    const cx = ((c.x + state.time * c.speed * 0.8 - camX * 0.3) % (CANVAS_W + 240)) - 120;
    const cy = c.y * 0.65 - skyTilt * 15 + (idx % 2) * 18;
    const cg = ctx.createRadialGradient(cx, cy, 8, cx, cy, c.w * 0.65);
    cg.addColorStop(0, "rgba(185, 155, 245, 0.18)");
    cg.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, c.w * 0.65, c.h * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // 2. Ancient Kingdom (Golden Sandstone Palaces, Floating Islands, Bridges, Aqueducts & Waterfalls)
  if (kingdomReveal > 0.01) {
    ctx.save();
    ctx.globalAlpha = kingdomReveal;
    const rise = (1 - kingdomReveal) * 70;
    ctx.translate(0, rise);

    // Distant Golden Sandstone Palaces (Far Parallax)
    const farX = -camX * 0.35;
    ctx.fillStyle = "#2b2048";
    ctx.beginPath();
    ctx.moveTo(0, 460);
    ctx.lineTo(140 + farX, 345);
    ctx.lineTo(250 + farX, 365);
    ctx.lineTo(360 + farX, 290);
    ctx.lineTo(470 + farX, 340);
    ctx.lineTo(650 + farX, 340);
    ctx.lineTo(760 + farX, 280);
    ctx.lineTo(890 + farX, 355);
    ctx.lineTo(1040 + farX, 325);
    ctx.lineTo(CANVAS_W, 430);
    ctx.lineTo(CANVAS_W, CANVAS_H);
    ctx.lineTo(0, CANVAS_H);
    ctx.closePath();
    ctx.fill();

    // Palace Domes & Golden Spires
    const palaces = [
      { x: 185 + farX, y: 345, w: 120, h: 95 },
      { x: 895 + farX, y: 335, w: 130, h: 105 },
    ];
    palaces.forEach((p) => {
      const pg = ctx.createLinearGradient(p.x, p.y - p.h, p.x, p.y + 40);
      pg.addColorStop(0, "#d9a54c");
      pg.addColorStop(1, "#5c3b2c");
      ctx.fillStyle = pg;
      ctx.fillRect(p.x - p.w / 2, p.y - p.h * 0.55, p.w, p.h * 0.85);
      ctx.beginPath();
      ctx.arc(p.x, p.y - p.h * 0.55, p.w * 0.32, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = "#ffd972";
      ctx.fillRect(p.x - 2, p.y - p.h * 0.95, 4, p.h * 0.25);
    });

    // Floating Islands with Glowing Crystals & Waterfalls
    const islands = [
      { x: 195 - camX * 0.55, y: 248 + Math.sin(t * 1.1) * 5, w: 135, h: 34 },
      { x: 915 - camX * 0.55, y: 235 + Math.cos(t * 0.95) * 5, w: 145, h: 36 },
    ];
    islands.forEach((isl) => {
      ctx.fillStyle = "#6e4c36";
      ctx.beginPath();
      ctx.moveTo(isl.x - isl.w / 2, isl.y);
      ctx.lineTo(isl.x + isl.w / 2, isl.y);
      ctx.lineTo(isl.x + isl.w * 0.2, isl.y + isl.h + 26);
      ctx.lineTo(isl.x - isl.w * 0.15, isl.y + isl.h + 18);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#d9a852";
      ctx.fillRect(isl.x - isl.w / 2 - 4, isl.y - 6, isl.w + 8, 9);

      // Glowing Waterfall from Floating Island
      const wfGrad = ctx.createLinearGradient(isl.x, isl.y, isl.x, isl.y + 185);
      wfGrad.addColorStop(0, "rgba(105, 245, 255, 0.85)");
      wfGrad.addColorStop(1, "rgba(105, 245, 255, 0.05)");
      ctx.fillStyle = wfGrad;
      ctx.fillRect(isl.x - 8, isl.y + 2, 16, 175);
    });

    // Elevated Golden Aqueducts & Arched Bridges (Midground)
    const midX = -camX * 0.72;
    const aqY = 425;
    ctx.fillStyle = "#9b6f35";
    ctx.fillRect(0, aqY, CANVAS_W, 24);
    ctx.fillStyle = "#f4c85b";
    ctx.fillRect(0, aqY - 3, CANVAS_W, 4);

    // Flowing Turquoise Water inside Aqueduct
    ctx.fillStyle = "#5beeff";
    ctx.fillRect(0, aqY + 4, CANVAS_W, 6);

    // Aqueduct Arches
    ctx.fillStyle = "#5c3d22";
    for (let ax = 40 + (midX % 90); ax < CANVAS_W; ax += 90) {
      ctx.fillRect(ax, aqY + 24, 18, 160);
      ctx.beginPath();
      ctx.arc(ax + 45, aqY + 62, 26, Math.PI, 0);
      ctx.lineWidth = 10;
      ctx.strokeStyle = "#7a5228";
      ctx.stroke();
    }

    // 3. The Eternal Obelisk (Centerpiece)
    const obX = CANVAS_W / 2 - camX * 0.88;
    const obBaseY = 472;
    const obH = 265;
    const obBaseW = 72;
    const obTopW = 34;

    // Stepped Temple Pedestal
    ctx.fillStyle = "#7d5428";
    ctx.fillRect(obX - 110, obBaseY, 220, 26);
    ctx.fillRect(obX - 80, obBaseY - 20, 160, 22);
    ctx.fillStyle = "#e3b354";
    ctx.fillRect(obX - 80, obBaseY - 22, 160, 4);

    // Obelisk Shaft
    const obGrad = ctx.createLinearGradient(obX - 36, obBaseY - obH, obX + 36, obBaseY);
    obGrad.addColorStop(0, "#f0c869");
    obGrad.addColorStop(0.5, "#b38038");
    obGrad.addColorStop(1, "#5c3b1e");
    ctx.fillStyle = obGrad;
    ctx.beginPath();
    ctx.moveTo(obX - obBaseW / 2, obBaseY - 20);
    ctx.lineTo(obX - obTopW / 2, obBaseY - obH + 38);
    ctx.lineTo(obX, obBaseY - obH);
    ctx.lineTo(obX + obTopW / 2, obBaseY - obH + 38);
    ctx.lineTo(obX + obBaseW / 2, obBaseY - 20);
    ctx.closePath();
    ctx.fill();

    // Illuminated Golden Inscriptions & Runes
    if (runeGlow > 0.02) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 234, 130, ${0.4 + 0.6 * runeGlow})`;
      ctx.shadowColor = "#69f5ff";
      ctx.shadowBlur = 14 * runeGlow;
      ctx.lineWidth = 2.5;
      const runeCount = 7;
      for (let r = 0; r < runeCount; r++) {
        const frac = r / runeCount;
        if (runeGlow < frac) break;
        const ry = obBaseY - 46 - r * 26;
        ctx.beginPath();
        ctx.moveTo(obX - 10, ry);
        ctx.lineTo(obX + 10, ry);
        ctx.moveTo(obX, ry - 7);
        ctx.lineTo(obX, ry + 7);
        ctx.stroke();
      }

      // Celestial Sky Beam from Pyramidion Tip
      const tipY = obBaseY - obH;
      const beamGrad = ctx.createLinearGradient(obX, tipY, obX, 0);
      beamGrad.addColorStop(0, `rgba(115, 248, 255, ${0.65 * runeGlow})`);
      beamGrad.addColorStop(0.5, `rgba(255, 224, 120, ${0.32 * runeGlow})`);
      beamGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(obX - 5, tipY);
      ctx.lineTo(obX + 5, tipY);
      ctx.lineTo(obX + 36, 0);
      ctx.lineTo(obX - 36, 0);
      ctx.closePath();
      ctx.fill();

      // Travelling Magical Energy Pulses along Aqueduct into Obelisk
      const pulseFrac = (t * 0.55) % 1;
      [obX - 320 + pulseFrac * 300, obX + 320 - pulseFrac * 300].forEach((px) => {
        const pg = ctx.createRadialGradient(px, aqY + 6, 2, px, aqY + 6, 22);
        pg.addColorStop(0, "rgba(125, 252, 255, 0.95)");
        pg.addColorStop(1, "rgba(125, 252, 255, 0)");
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(px, aqY + 6, 22, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();
    }

    ctx.restore();
  }

  // 4. Floating Golden Dust & Magical Motes
  state.magicMotes.forEach((m, idx) => {
    const mx = ((m.x + Math.sin(t * 0.8 + idx) * 18) + CANVAS_W) % CANVAS_W;
    const my = ((m.y - t * 14) % CANVAS_H + CANVAS_H) % CANVAS_H;
    ctx.fillStyle = idx % 2 === 0 ? "rgba(255, 218, 115, 0.55)" : "rgba(105, 245, 255, 0.5)";
    ctx.beginPath();
    ctx.arc(mx, my, m.r || 1.8, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.restore();
}

function renderLevelTransition(ctx, lt) {
  const idx = lt.levelIndex;
  const p = Math.min(1, lt.timer / lt.duration);
  const t = state.time;
  const rm = state.reducedMotion;
  const camX = rm ? 0 : (p - 0.5) * 44;
  const camZoom = rm ? 1 : 1 + p * 0.06;

  ctx.save();
  ctx.translate(CANVAS_W / 2, CANVAS_H / 2);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);

  // Base sky per level
  const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  if (idx === 0) {
    sky.addColorStop(0, "#101942");
    sky.addColorStop(0.55, "#46295a");
    sky.addColorStop(1, "#c87d42");
  } else if (idx === 1) {
    sky.addColorStop(0, "#0b1438");
    sky.addColorStop(0.55, "#232a63");
    sky.addColorStop(1, "#8f6234");
  } else if (idx === 2) {
    sky.addColorStop(0, "#070b24");
    sky.addColorStop(0.55, "#19204a");
    sky.addColorStop(1, "#3b2c44");
  } else if (idx === 3) {
    sky.addColorStop(0, "#110726");
    sky.addColorStop(0.55, "#2c114d");
    sky.addColorStop(1, "#4e2447");
  } else {
    sky.addColorStop(0, "#04071a");
    sky.addColorStop(0.5, "#1a144a");
    sky.addColorStop(1, "#46316b");
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Twinkling stars
  state.stars.forEach((s) => {
    const tw = 0.4 + 0.6 * Math.sin(t * s.speed + s.phase);
    ctx.fillStyle = `rgba(255, 240, 195, ${tw * 0.65})`;
    ctx.beginPath();
    ctx.arc(((s.x - camX * 0.2 + CANVAS_W) % CANVAS_W), s.y * 0.68, s.r, 0, Math.PI * 2);
    ctx.fill();
  });

  if (idx === 0) {
    // LEVEL 1 – FORGOTTEN OASIS: Golden desert particles, ancient oasis reveal, gentle turquoise water
    ctx.fillStyle = "#8a5228";
    ctx.beginPath();
    ctx.moveTo(0, 440);
    ctx.quadraticCurveTo(280 - camX * 0.5, 360, 580 - camX * 0.5, 420);
    ctx.quadraticCurveTo(860 - camX * 0.5, 470, CANVAS_W, 390);
    ctx.lineTo(CANVAS_W, CANVAS_H);
    ctx.lineTo(0, CANVAS_H);
    ctx.closePath();
    ctx.fill();

    const poolGrad = ctx.createRadialGradient(560 - camX * 0.8, 495, 20, 560 - camX * 0.8, 495, 290);
    poolGrad.addColorStop(0, "rgba(105, 245, 255, 0.92)");
    poolGrad.addColorStop(0.6, "rgba(26, 158, 184, 0.78)");
    poolGrad.addColorStop(1, "rgba(12, 65, 92, 0)");
    ctx.fillStyle = poolGrad;
    ctx.beginPath();
    ctx.ellipse(560 - camX * 0.8, 495, 270, 58, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(205, 255, 255, 0.45)";
    ctx.lineWidth = 1.6;
    for (let r = 0; r < 3; r++) {
      const rw = ((t * 45 + r * 70) % 210) + 30;
      ctx.beginPath();
      ctx.ellipse(560 - camX * 0.8, 495, rw, rw * 0.18, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (let i = 0; i < 36; i++) {
      const dx = ((i * 73 + t * 55) % (CANVAS_W + 40)) - 20;
      const dy = 180 + (i * 41) % 380 + Math.sin(t * 2 + i) * 10;
      ctx.fillStyle = "rgba(255, 215, 115, 0.65)";
      ctx.beginPath();
      ctx.arc(dx, dy, 1.8 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (idx === 1) {
    // LEVEL 2 – GOLDEN AQUEDUCTS: Animated golden bridges, flowing water, royal architecture
    const bx = -camX * 0.65;
    ctx.fillStyle = "#5c3b24";
    ctx.fillRect(0, 345, CANVAS_W, 34);
    ctx.fillStyle = "#f4c85b";
    ctx.fillRect(0, 342, CANVAS_W, 5);
    ctx.fillStyle = "#4fe9ff";
    ctx.fillRect(0, 353, CANVAS_W, 9);

    for (let ax = 50 + (bx % 120); ax < CANVAS_W; ax += 120) {
      ctx.fillStyle = "#7a512a";
      ctx.fillRect(ax, 379, 22, 210);
      ctx.strokeStyle = "#d9a44c";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(ax + 60, 415, 36, Math.PI, 0);
      ctx.stroke();
    }

    for (let i = 0; i < 16; i++) {
      const wx = ((i * 75 + t * 180) % (CANVAS_W + 40)) - 20;
      ctx.fillStyle = "rgba(210, 255, 255, 0.85)";
      ctx.beginPath();
      ctx.ellipse(wx, 357, 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (idx === 2) {
    // LEVEL 3 – GUARDIAN CITADEL: Guardian statues, glowing ancient symbols, fortress reveal
    const gx = -camX * 0.7;
    ctx.fillStyle = "#222745";
    ctx.fillRect(140 + gx, 260, 840, 320);
    ctx.fillStyle = "#363c63";
    for (let x = 150 + gx; x < 960 + gx; x += 65) {
      ctx.fillRect(x, 238, 36, 26);
    }

    [290 + gx, 830 + gx].forEach((sx) => {
      ctx.fillStyle = "#7d5b2d";
      ctx.fillRect(sx - 28, 290, 56, 175);
      ctx.beginPath();
      ctx.arc(sx, 275, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#69f5ff";
      ctx.beginPath();
      ctx.arc(sx - 7, 272, 3.2, 0, Math.PI * 2);
      ctx.arc(sx + 7, 272, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });

    const symbols = ["☥", "◈", "𓂀", "✦"];
    ctx.font = "bold 28px Georgia, serif";
    ctx.textAlign = "center";
    symbols.forEach((sym, i) => {
      const glow = 0.5 + 0.5 * Math.sin(t * 3.5 + i);
      ctx.fillStyle = `rgba(105, 245, 255, ${0.4 + 0.6 * glow})`;
      ctx.fillText(sym, 410 + i * 100 + gx * 0.5, 345);
    });
  } else if (idx === 3) {
    // LEVEL 4 – SHATTERED LABYRINTH: Purple storms, floating broken structures, moving sand
    const storm = ctx.createRadialGradient(560, 210, 20, 560, 210, 420);
    storm.addColorStop(0, "rgba(182, 85, 255, 0.35)");
    storm.addColorStop(0.6, "rgba(102, 42, 185, 0.2)");
    storm.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = storm;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    if (Math.sin(t * 9) > 0.82) {
      ctx.strokeStyle = "rgba(215, 170, 255, 0.8)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(460, 20);
      ctx.lineTo(490, 120);
      ctx.lineTo(445, 190);
      ctx.lineTo(480, 285);
      ctx.stroke();
    }

    [
      { x: 240, y: 260, w: 68, h: 110, ph: 0 },
      { x: 560, y: 225, w: 84, h: 135, ph: 1.4 },
      { x: 870, y: 270, w: 64, h: 105, ph: 2.7 },
    ].forEach((b) => {
      const fy = b.y + Math.sin(t * 1.8 + b.ph) * 10;
      ctx.fillStyle = "#5c3b5c";
      ctx.fillRect(b.x - b.w / 2 - camX * 0.6, fy, b.w, b.h);
      ctx.fillStyle = "#c97aff";
      ctx.fillRect(b.x - b.w / 2 - camX * 0.6, fy, b.w, 4);
    });

    ctx.strokeStyle = "rgba(244, 195, 125, 0.32)";
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 18; i++) {
      const sx = ((i * 80 + t * 240) % (CANVAS_W + 120)) - 100;
      const sy = 360 + (i * 23) % 210;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 65, sy - 6);
      ctx.stroke();
    }
  } else {
    // LEVEL 5 – ETERNAL OBELISK: Celestial energy, glowing golden runes, temple reveal
    const ox = CANVAS_W / 2 - camX * 0.5;
    ctx.fillStyle = "#6e4b26";
    [220, 340, 780, 900].forEach((cx) => {
      ctx.fillRect(cx - 18 - camX * 0.6, 220, 36, 360);
      ctx.fillStyle = "#f4c85b";
      ctx.fillRect(cx - 22 - camX * 0.6, 214, 44, 10);
      ctx.fillStyle = "#6e4b26";
    });

    const obGrad = ctx.createLinearGradient(ox - 34, 140, ox + 34, 520);
    obGrad.addColorStop(0, "#ffe494");
    obGrad.addColorStop(0.5, "#bd8738");
    obGrad.addColorStop(1, "#5c3b1e");
    ctx.fillStyle = obGrad;
    ctx.beginPath();
    ctx.moveTo(ox - 36, 520);
    ctx.lineTo(ox - 18, 185);
    ctx.lineTo(ox, 140);
    ctx.lineTo(ox + 18, 185);
    ctx.lineTo(ox + 36, 520);
    ctx.closePath();
    ctx.fill();

    const beam = ctx.createLinearGradient(ox, 140, ox, 0);
    beam.addColorStop(0, "rgba(105, 245, 255, 0.72)");
    beam.addColorStop(1, "rgba(105, 245, 255, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(ox - 6, 140);
    ctx.lineTo(ox + 6, 140);
    ctx.lineTo(ox + 34, 0);
    ctx.lineTo(ox - 34, 0);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#ffe588";
    ctx.lineWidth = 2.4;
    for (let r = 0; r < 6; r++) {
      if (p < r / 6) break;
      const ry = 460 - r * 44;
      ctx.beginPath();
      ctx.moveTo(ox - 10, ry);
      ctx.lineTo(ox + 10, ry);
      ctx.moveTo(ox, ry - 8);
      ctx.lineTo(ox, ry + 8);
      ctx.stroke();
    }
  }

  // Drifting sandstone dust particles & rotating ancient bronze gear accent
  for (let d = 0; d < 20; d++) {
    const dx = ((d * 67 + t * 48) % (CANVAS_W + 30)) - 15;
    const dy = 80 + (d * 53) % (CANVAS_H - 120) + Math.sin(t * 1.8 + d) * 8;
    ctx.fillStyle = "rgba(255, 224, 148, 0.42)";
    ctx.beginPath();
    ctx.arc(dx, dy, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(64, CANVAS_H - 64);
  ctx.rotate(t * 0.8);
  ctx.strokeStyle = "rgba(244, 200, 91, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.stroke();
  for (let g = 0; g < 6; g++) {
    const a = (g / 6) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -23, Math.sin(a) * -23);
    ctx.lineTo(Math.cos(a) * 23, Math.sin(a) * 23);
    ctx.stroke();
  }
  ctx.restore();

  // Gradual reveal from/into dark veil (0..0.18 fade-in, 0.85..1.0 crossfade)
  if (p < 0.18) {
    ctx.fillStyle = `rgba(4, 7, 22, ${(1 - p / 0.18) * 0.75})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  } else if (p > 0.85) {
    ctx.fillStyle = `rgba(4, 7, 22, ${((p - 0.85) / 0.15) * 0.45})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }

  ctx.restore();
}

function renderScene(ctx) {
  if (state.mode === "intro") {
    renderOpeningCinematic(ctx);
    drawMagicalMotes(ctx);
    return;
  }
  if (state.mode === "level_transition") {
    renderLevelTransition(ctx, state.levelTransition);
    return;
  }

  const lvl = state.level;
  const themeKey = lvl ? lvl.themeKey : "courtyard";
  const theme = THEMES[themeKey];

  const zoom = state.cameraFocus ? (state.cameraFocus.zoom || 1) : 1;
  ctx.save();
  if (zoom > 1.0005) {
    ctx.translate(CANVAS_W / 2, CANVAS_H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);
  }

  renderBackground(ctx, themeKey, theme);
  renderMidground(ctx, theme, themeKey);
  renderForeground(ctx, lvl, theme);
  renderGameObjects(ctx, lvl, theme);

  // Subtle non-blocking foreground silhouette framing (0.65x parallax)
  const fgPx = state.parallax ? state.parallax.x * 0.65 : 0;
  ctx.save();
  ctx.fillStyle = "rgba(8, 12, 28, 0.36)";
  ctx.beginPath();
  ctx.moveTo(-20 + fgPx, CANVAS_H);
  ctx.lineTo(-20 + fgPx, CANVAS_H - 36);
  ctx.quadraticCurveTo(18 + fgPx, CANVAS_H - 18, 52 + fgPx, CANVAS_H);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(CANVAS_W + 20 + fgPx, CANVAS_H);
  ctx.lineTo(CANVAS_W + 20 + fgPx, CANVAS_H - 36);
  ctx.quadraticCurveTo(CANVAS_W - 18 + fgPx, CANVAS_H - 18, CANVAS_W - 52 + fgPx, CANVAS_H);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();

  if (state.celebrationFlash > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 232, 148, ${state.celebrationFlash * 0.38})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }

  if (state.finale.active && lvl) {
    renderFinaleSequence(ctx, lvl);
  }

  if (state.mode === "showcase") {
    renderShowcaseHighlight(ctx);
  }

  renderHUD();
}

function renderShowcaseHighlight(ctx) {
  const sc = state.showcase;
  if (sc.targetX == null || sc.targetY == null) return;
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 4.2);
  const r = (sc.targetRadius || 58) + pulse * 10;

  ctx.save();
  // Subtle spotlight halo
  const halo = ctx.createRadialGradient(sc.targetX, sc.targetY, r * 0.2, sc.targetX, sc.targetY, r * 1.65);
  halo.addColorStop(0, "rgba(105, 245, 255, 0.22)");
  halo.addColorStop(0.6, "rgba(244, 200, 91, 0.14)");
  halo.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sc.targetX, sc.targetY, r * 1.65, 0, Math.PI * 2);
  ctx.fill();

  // Animated rotating/pulsing golden-turquoise ring
  ctx.strokeStyle = `rgba(105, 245, 255, ${0.65 + pulse * 0.35})`;
  ctx.lineWidth = 2.6;
  ctx.setLineDash([10, 7]);
  ctx.lineDashOffset = -state.time * 28;
  ctx.beginPath();
  ctx.arc(sc.targetX, sc.targetY, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.strokeStyle = `rgba(255, 218, 115, ${0.5 + pulse * 0.4})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(sc.targetX, sc.targetY, r + 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function renderFinaleSequence(ctx, lvl) {
  const prog = Math.min(1, state.finale.timer / state.finale.duration);
  ctx.save();
  const illume = Math.sin(prog * Math.PI * 0.85) * 0.36;
  const rad = ctx.createRadialGradient(560, 230, 30, 560, 230, 540);
  rad.addColorStop(0, `rgba(120, 250, 255, ${illume})`);
  rad.addColorStop(0.5, `rgba(255, 224, 130, ${illume * 0.75})`);
  rad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  if (lvl.obelisks) {
    lvl.obelisks.forEach((ob) => {
      const tipY = ob.y - ob.height;
      ctx.fillStyle = `rgba(140, 252, 255, ${0.28 + 0.28 * prog})`;
      ctx.beginPath();
      ctx.moveTo(ob.x - 5, tipY);
      ctx.lineTo(ob.x + 5, tipY);
      ctx.lineTo(ob.x + 34, 0);
      ctx.lineTo(ob.x - 34, 0);
      ctx.closePath();
      ctx.fill();
    });

    // Converging energy arcs from Solar & Lunar Obelisks into the central Eternal Obelisk
    if (lvl.obelisks.length >= 3) {
      const [leftOb, centerOb, rightOb] = lvl.obelisks;
      const cx = centerOb.x;
      const cy = centerOb.y - centerOb.height;
      ctx.strokeStyle = `rgba(255, 228, 135, ${0.45 + 0.45 * Math.sin(prog * Math.PI)})`;
      ctx.lineWidth = 2.6;
      [leftOb, rightOb].forEach((sideOb) => {
        ctx.beginPath();
        ctx.moveTo(sideOb.x, sideOb.y - sideOb.height);
        ctx.quadraticCurveTo((sideOb.x + cx) / 2, cy - 55, cx, cy);
        ctx.stroke();
      });

      // Expanding celestial resonance ring
      const ringR = 25 + prog * 240;
      ctx.strokeStyle = `rgba(105, 245, 255, ${(1 - prog) * 0.75})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy + 24, ringR, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (prog > 0.25 && prog < 0.95) {
    const textAlpha = Math.sin(((prog - 0.25) / 0.7) * Math.PI);
    ctx.fillStyle = `rgba(255, 236, 168, ${textAlpha})`;
    ctx.font = "bold 24px Georgia, serif";
    ctx.textAlign = "center";
    ctx.shadowColor = "#69f5ff";
    ctx.shadowBlur = 16;
    ctx.fillText("✦ THE ETERNAL OBELISK AWAKENS ✦", CANVAS_W / 2, 74);
  }
  ctx.restore();
}

function finishFinale() {
  if (!state.finale.active) return;
  state.finale.active = false;
  state.mode = "victory";
  document.getElementById("btn-skip-finale").classList.add("hidden");
  showOverlay("screen-victory");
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
      // Fluted carved sandstone column grooves & highlights
      ctx.strokeStyle = "rgba(43, 22, 10, 0.34)";
      ctx.lineWidth = 1.5;
      for (let gx = plat.x + 8; gx < plat.x + plat.w - 6; gx += 8) {
        ctx.beginPath();
        ctx.moveTo(gx, plat.y + 10);
        ctx.lineTo(gx, plat.y + plat.h - 12);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255, 241, 184, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plat.x + 3, plat.y + 10);
      ctx.lineTo(plat.x + 3, plat.y + plat.h - 12);
      ctx.stroke();

      ctx.fillStyle = theme.accentGold;
      ctx.fillRect(plat.x - 4, plat.y, plat.w + 8, 8);
      ctx.fillRect(plat.x - 4, plat.y + plat.h - 10, plat.w + 8, 10);

      // Glowing Carved Runes on Pillars (illuminate as cisterns fill & channels flow)
      ctx.fillStyle = theme.runeColor;
      ctx.globalAlpha = Math.min(1, 0.4 + state.worldActivity * 0.4 + 0.2 * Math.sin(state.time * 2.5 + plat.x));
      ctx.font = "12px Georgia, serif";
      ctx.textAlign = "center";
      for (let yy = plat.y + 32; yy < plat.y + plat.h - 24; yy += 38) {
        ctx.fillText("◈", plat.x + plat.w / 2, yy);
      }
      ctx.globalAlpha = 1;
    } else {
      // Golden Frieze Trim & Sandstone Masonry Seams (brightens as water network restores)
      const act = state.worldActivity || 0;
      ctx.save();
      ctx.fillStyle = theme.accentGold;
      ctx.globalAlpha = 0.35 + act * 0.52;
      if (act > 0.35) {
        ctx.shadowColor = act > 0.75 ? "#69f5ff" : theme.accentGold;
        ctx.shadowBlur = act * 10;
      }
      ctx.fillRect(plat.x + 2, plat.y + 2, plat.w - 4, 4);
      ctx.restore();

      ctx.strokeStyle = "rgba(43, 22, 10, 0.38)";
      ctx.lineWidth = 1;
      if (plat.h >= 24) {
        ctx.beginPath();
        ctx.moveTo(plat.x + 2, plat.y + Math.min(18, plat.h * 0.5));
        ctx.lineTo(plat.x + plat.w - 2, plat.y + Math.min(18, plat.h * 0.5));
        ctx.stroke();
      }
      for (let xx = plat.x + 48; xx < plat.x + plat.w; xx += 48) {
        ctx.beginPath();
        ctx.moveTo(xx, plat.y + 6);
        ctx.lineTo(xx, plat.y + Math.min(plat.h, 36));
        ctx.stroke();
      }

      // Subtle bottom shadow bevel
      ctx.fillStyle = "rgba(18, 9, 4, 0.36)";
      ctx.fillRect(plat.x + 2, plat.y + plat.h - 4, plat.w - 4, 3);

      if (act > 0.25 && plat.w >= 140) {
        ctx.save();
        ctx.fillStyle = act > 0.75 ? "#7cf5ff" : theme.runeColor;
        ctx.globalAlpha = Math.min(0.85, (act - 0.2) * 0.95);
        ctx.font = "10px Georgia, serif";
        ctx.textAlign = "center";
        for (let rx = plat.x + 72; rx < plat.x + plat.w - 40; rx += 96) {
          ctx.fillText("✦", rx, plat.y + 18);
        }
        ctx.restore();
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
      ctx.fillStyle = theme.accentGold;
      ctx.font = "9px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("☥", bx + sway * 0.45, by + 20);
      ctx.restore();
    });
}

function drawReactiveCrystals(ctx, lvl, theme) {
  const anyFlow = lvl.channels.some((c) => c.flow > 0.2);
  lvl.platforms
    .filter((p) => p.style === "ledge")
    .forEach((ledge, idx) => {
      const cx = ledge.x + 14;
      const cy = ledge.y - 6;
      const nearPointer = Math.hypot(state.pointer.x - cx, state.pointer.y - cy) < 95;
      const boost = nearPointer || anyFlow ? 1 : 0;
      const bob = Math.sin(state.time * (2.2 + boost * 2) + idx) * (2 + boost * 2);

      ctx.save();
      if (boost) {
        const cGlow = ctx.createRadialGradient(cx, cy + bob, 2, cx, cy + bob, 22);
        cGlow.addColorStop(0, "rgba(110, 248, 255, 0.32)");
        cGlow.addColorStop(1, "rgba(110, 248, 255, 0)");
        ctx.fillStyle = cGlow;
        ctx.beginPath();
        ctx.arc(cx, cy + bob, 22, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = boost ? "#8af7ff" : theme.runeColor;
      ctx.globalAlpha = boost ? 0.92 : 0.62;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 10 + bob);
      ctx.lineTo(cx + 6, cy + bob);
      ctx.lineTo(cx, cy + 7 + bob);
      ctx.lineTo(cx - 6, cy + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8 + bob);
      ctx.lineTo(cx + 2.5, cy + bob);
      ctx.lineTo(cx, cy + 4 + bob);
      ctx.closePath();
      ctx.fill();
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

function tracePartialPolyline(ctx, pts, maxNorm) {
  if (pts.length < 2 || maxNorm <= 0) return null;
  if (maxNorm >= 0.995) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    return pts[pts.length - 1];
  }
  let totalLen = 0;
  const segLens = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    segLens.push(l);
    totalLen += l;
  }
  if (totalLen === 0) return pts[0];
  let rem = Math.max(0, Math.min(1, maxNorm)) * totalLen;
  let headPt = pts[0];
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 0; i < segLens.length; i++) {
    const segL = segLens[i];
    if (rem >= segL || segL === 0) {
      ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
      headPt = pts[i + 1];
      rem -= segL;
    } else {
      const localT = rem / segL;
      headPt = {
        x: pts[i].x + (pts[i + 1].x - pts[i].x) * localT,
        y: pts[i].y + (pts[i + 1].y - pts[i].y) * localT,
      };
      ctx.lineTo(headPt.x, headPt.y);
      break;
    }
  }
  return headPt;
}

function drawChannels(ctx, lvl, theme) {
  lvl.channels.forEach((ch) => {
    if (ch.hidden) return;
    const pts = ch.points;
    if (pts.length < 2) return;

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.strokeStyle = ch.disconnected ? "#8f3229" : ch.blocked ? "#8c4b1e" : "#5c3512";
    ctx.lineWidth = 19;
    if (ch.disconnected) ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Warm Bronze Pipe Body & Metallic Specular Rim
    ctx.strokeStyle = ch.disconnected ? "#4a1c1a" : ch.blocked ? "#6e3b18" : "#b57a2c";
    ctx.lineWidth = 14.5;
    ctx.stroke();

    if (!ch.disconnected && !ch.blocked) {
      ctx.strokeStyle = "rgba(255, 232, 165, 0.32)";
      ctx.lineWidth = 12;
      ctx.stroke();
    }

    // Recessed Cutaway Pipe Interior & Glass-Sheen Conduit Highlight
    ctx.strokeStyle = "#0b1529";
    ctx.lineWidth = 9.5;
    ctx.stroke();

    ctx.strokeStyle = "rgba(190, 245, 255, 0.14)";
    ctx.lineWidth = 2;
    ctx.stroke();

    const fillNorm = Math.max(0, Math.min(1, ch.fill !== undefined ? ch.fill : (ch.flow > 0.2 ? 1 : 0)));
    if (ch.flow > 0.2 || fillNorm > 0.04) {
      const flowWidth = Math.min(11, (4.5 + ch.flow * 0.2) * (0.45 + 0.55 * fillNorm));
      const flowSpeed = 70 + ch.flow * 2.2;

      const headPt = tracePartialPolyline(ctx, pts, fillNorm);
      if (headPt) {
        if ((ch.pressure || 0) >= 0.65) {
          ctx.shadowColor = "#7cf5ff";
          ctx.shadowBlur = 10;
        }
        // Deep turquoise base stream
        ctx.strokeStyle = "#0e7ab8";
        ctx.lineWidth = flowWidth;
        ctx.stroke();

        // Luminous mid-stream core
        ctx.strokeStyle = "#26caf5";
        ctx.lineWidth = Math.max(2.6, flowWidth * 0.66);
        ctx.stroke();

        // Flowing foam & caustic streaks
        ctx.strokeStyle = "rgba(195, 253, 255, 0.88)";
        ctx.lineWidth = Math.max(1.8, flowWidth * 0.36);
        ctx.setLineDash([12, 14]);
        ctx.lineDashOffset = -state.time * flowSpeed;
        ctx.stroke();

        // Subtle golden sun-glint reflections on flowing water
        if (ch.flow > 0.2) {
          ctx.strokeStyle = "rgba(255, 240, 180, 0.36)";
          ctx.lineWidth = 1.4;
          ctx.setLineDash([5, 24]);
          ctx.lineDashOffset = -state.time * (flowSpeed * 1.18) + 8;
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.shadowBlur = 0;

        // Advancing water front crest when spreading into an empty channel
        if (fillNorm > 0.04 && fillNorm < 0.97) {
          ctx.fillStyle = "#d9feff";
          ctx.shadowColor = "#69f5ff";
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(headPt.x, headPt.y, Math.max(3.5, flowWidth * 0.58), 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      // Visible Water Leakage Droplets on Damaged Channels
      if (ch.leakRate && ch.flow > 0.2) {
        const leakPt = getPointAlongPolyline(pts, 0.5);
        ctx.fillStyle = "rgba(105, 245, 255, 0.78)";
        for (let d = 0; d < 3; d++) {
          const dropY = leakPt.y + 6 + ((state.time * 42 + d * 12) % 34);
          ctx.beginPath();
          ctx.arc(leakPt.x + (d - 1) * 5, dropY, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Animated Glowing Water Parcels & Directional Flow Chevrons
      if (fillNorm > 0.15) {
        ctx.fillStyle = "#c4fdff";
        for (let i = 0; i < 3; i++) {
          const tNorm = (((state.time * (0.45 + ch.flow * 0.01) + i / 3) % 1) * fillNorm);
          const pt = getPointAlongPolyline(pts, tNorm);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 3.2 * Math.min(1, fillNorm + 0.2), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (ch.flow > 0.2 && fillNorm > 0.2) {
        const flowT = ((state.time * 0.55) % 1) * Math.max(0.25, fillNorm - 0.06);
        const pA = getPointAlongPolyline(pts, flowT);
        const pB = getPointAlongPolyline(pts, Math.min(1, flowT + 0.03));
        const ang = Math.atan2(pB.y - pA.y, pB.x - pA.x);
        ctx.save();
        ctx.translate(pA.x, pA.y);
        ctx.rotate(ang);
        ctx.fillStyle = "rgba(255, 246, 200, 0.92)";
        ctx.font = "bold 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("▸", 0, 0);
        ctx.restore();
      }
    } else if (ch.disconnected) {
      const midPt = getPointAlongPolyline(pts, 0.5);
      ctx.fillStyle = "#ff7866";
      ctx.font = "bold 9px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("⚠ DISCONNECTED", midPt.x, midPt.y - 12);
    } else if (ch.blocked) {
      // Visual Backed-Up / Blocked Channel Indicator
      const pulse = 5 + Math.sin(state.time * 8) * 2;
      ctx.fillStyle = "rgba(255, 132, 76, 0.85)";
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, pulse, 0, Math.PI * 2);
      ctx.fill();

      const midPt = getPointAlongPolyline(pts, 0.5);
      ctx.fillStyle = "#ff9d6e";
      ctx.font = "bold 9px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("⚠ BLOCKED", midPt.x, midPt.y - 12);
    }
    // Pipe Joint Connectors, Elbows, Support Brackets & Basin Nozzles
    drawChannelFittings(ctx, ch, pts, theme);
    ctx.restore();
  });
}

function drawChannelFittings(ctx, ch, pts, theme) {
  const isFlowing = ch.flow > 0.2;
  const collarFill = "#9c631c";
  const collarStroke = isFlowing ? "#fff1b8" : theme.accentGold;

  // 1. Pipe Support Brackets on long horizontal spans
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist >= 110 && Math.abs(a.y - b.y) <= 2) {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      ctx.fillStyle = theme.stoneDark;
      ctx.fillRect(mx - 6, my + 7, 12, 12);
      ctx.fillStyle = collarFill;
      ctx.strokeStyle = collarStroke;
      ctx.lineWidth = 1.2;
      ctx.fillRect(mx - 7, my - 10, 14, 20);
      ctx.strokeRect(mx - 7, my - 10, 14, 20);
    }
  }

  // 2. Bronze Coupling Flange at Inlet (pts[0])
  ctx.fillStyle = collarFill;
  ctx.strokeStyle = collarStroke;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(pts[0].x - 7, pts[0].y - 10, 14, 20, 3);
  ctx.fill();
  ctx.stroke();

  // 3. 90-Degree Bronze Elbow Joints at Bends
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    ctx.fillStyle = collarFill;
    ctx.strokeStyle = collarStroke;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(p.x - 10, p.y - 10, 20, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isFlowing ? "#69f5ff" : "#fff1b8";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Flared Discharge Nozzle at Basin Outlet (pts[last])
  if (ch.toBasin) {
    const end = pts[pts.length - 1];
    ctx.fillStyle = collarFill;
    ctx.strokeStyle = collarStroke;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(end.x - 8, end.y - 6);
    ctx.lineTo(end.x + 8, end.y - 6);
    ctx.lineTo(end.x + 11, end.y + 5);
    ctx.lineTo(end.x - 11, end.y + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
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

      const waveAmp = b.gaining ? 3.1 : b.draining ? 2.5 : 1.7;
      ctx.fillStyle = wGrad;
      ctx.beginPath();
      ctx.moveTo(b.x + 3, b.y + b.h - 2);
      ctx.lineTo(b.x + 3, wy);
      for (let wx = b.x + 3; wx <= b.x + b.w - 3; wx += 8) {
        const wave = Math.sin(state.time * 4.2 + wx * 0.09) * waveAmp;
        ctx.lineTo(wx, wy + wave);
      }
      ctx.lineTo(b.x + b.w - 3, b.y + b.h - 2);
      ctx.closePath();
      ctx.fill();

      // Dual-frequency surface foam crest & sunlit highlight
      ctx.strokeStyle = b.isOverflow ? "rgba(210, 180, 130, 0.5)" : "rgba(225, 254, 255, 0.88)";
      ctx.lineWidth = b.gaining ? 2.2 : 1.6;
      ctx.beginPath();
      for (let wx = b.x + 5; wx <= b.x + b.w - 5; wx += 7) {
        const wave = Math.sin(state.time * 4.2 + wx * 0.09) * waveAmp + Math.cos(state.time * 6.5 - wx * 0.14) * (waveAmp * 0.28);
        if (wx === b.x + 5) ctx.moveTo(wx, wy + wave);
        else ctx.lineTo(wx, wy + wave);
      }
      ctx.stroke();

      // Water-Arrival Surface Ripples when cistern is actively receiving water
      if (b.gaining && !b.isOverflow) {
        const ripR = 6 + ((state.time * 28) % 18);
        const ripAlpha = Math.max(0, 1 - (ripR - 6) / 18) * 0.75;
        ctx.strokeStyle = `rgba(180, 253, 255, ${ripAlpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(b.x + b.w / 2, wy + 1, ripR, 3.2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Subtle underwater caustic light ribbons & rising bubbles
      if (!b.isOverflow && waterH > 18) {
        ctx.save();
        ctx.strokeStyle = "rgba(155, 252, 255, 0.16)";
        ctx.lineWidth = 3;
        for (let c = 0; c < 2; c++) {
          const cx = b.x + 16 + ((c * 38 + state.time * 12) % Math.max(12, b.w - 32));
          ctx.beginPath();
          ctx.moveTo(cx, wy + 5);
          ctx.lineTo(cx - 8, b.y + b.h - 5);
          ctx.stroke();
        }
        ctx.restore();
      }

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

      // Atmospheric mist & magical blue rune highlights above active cisterns
      if (!b.isOverflow && fillRatio > 0.25) {
        ctx.save();
        const mistAlpha = 0.08 + fillRatio * 0.1;
        const mistGrad = ctx.createRadialGradient(b.x + b.w / 2, wy, 4, b.x + b.w / 2, wy, b.w * 0.6);
        mistGrad.addColorStop(0, `rgba(140, 250, 255, ${mistAlpha})`);
        mistGrad.addColorStop(1, "rgba(140, 250, 255, 0)");
        ctx.fillStyle = mistGrad;
        ctx.fillRect(b.x - 10, wy - 18, b.w + 20, 28);
        ctx.restore();
      }
    }

    const targetReached = Boolean(b.isTarget && fillRatio >= 0.99);

    ctx.save();
    if (b.overflowing) {
      ctx.shadowColor = "#ff9654";
      ctx.shadowBlur = 14;
    } else if (targetReached) {
      ctx.shadowColor = "#ffe07d";
      ctx.shadowBlur = 16;
    } else if (b.gaining) {
      ctx.shadowColor = "#69f5ff";
      ctx.shadowBlur = 12;
    }
    ctx.strokeStyle = b.overflowing ? "#ff9654" : targetReached ? "#ffe07d" : b.isTarget ? theme.accentGold : theme.stoneLight;
    ctx.lineWidth = 4;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.restore();

    if (targetReached) {
      ctx.save();
      ctx.fillStyle = "#69f5ff";
      ctx.font = "bold 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("✦ FILLED", b.x + b.w / 2, b.y - 6);
      ctx.restore();
    } else if (!b.isOverflow && (b.overflowing || (fillRatio >= 0.92 && b.gaining))) {
      ctx.save();
      ctx.fillStyle = b.overflowing ? "#ff8b66" : "#ffd35c";
      ctx.font = "bold 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(b.overflowing ? "⚠ OVERFLOW" : "⚠ NEAR FULL", b.x + b.w / 2, b.y - 6);
      ctx.restore();
    }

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
  // Mechanical linkages between explicitly connected pumps
  lvl.pumps.forEach((p) => {
    if (!p.linkedPumpId) return;
    const other = lvl.pumps.find((x) => x.id === p.linkedPumpId);
    if (!other) return;
    const x1 = (p.x1 + p.x2) / 2;
    const y1 = (p.y1 + p.y2) / 2;
    const x2 = (other.x1 + other.x2) / 2;
    const y2 = (other.y1 + other.y2) / 2;
    ctx.save();
    ctx.strokeStyle = p.active ? "rgba(255, 224, 125, 0.85)" : "rgba(168, 116, 58, 0.45)";
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = p.active ? -p.phase * 14 : 0;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (p.active) {
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      ctx.fillStyle = "#69f5ff";
      ctx.beginPath();
      ctx.arc(mx, my, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  lvl.pumps.forEach((p) => {
    // Bronze Intake Pipe connecting source basin water directly to pump intake (x1, y1)
    const srcBasin = getBasin(p.fromBasin);
    if (srcBasin) {
      const basinRight = srcBasin.x + srcBasin.w;
      if (p.x1 > basinRight - 4 && p.x1 <= basinRight + 45) {
        // Horizontal bronze inlet pipe from basin wall into pump intake
        const wallX = basinRight - 4;
        ctx.save();
        ctx.strokeStyle = "#4d2d11";
        ctx.lineWidth = 14;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(wallX, p.y1);
        ctx.lineTo(p.x1, p.y1);
        ctx.stroke();

        ctx.strokeStyle = p.lifting ? "#26caf5" : "#8c591e";
        ctx.lineWidth = 7;
        ctx.stroke();

        // Bronze wall flange at basin outlet
        ctx.fillStyle = "#c98c2b";
        ctx.strokeStyle = "#fff1b8";
        ctx.lineWidth = 1.2;
        ctx.fillRect(wallX - 3, p.y1 - 9, 7, 18);
        ctx.strokeRect(wallX - 3, p.y1 - 9, 7, 18);

        if (p.lifting) {
          ctx.fillStyle = "#9cf9ff";
          const span = Math.max(8, p.x1 - wallX);
          const dx = wallX + ((state.time * 42) % span);
          ctx.beginPath();
          ctx.arc(dx, p.y1, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else {
        const intakeBottomY = Math.min(srcBasin.y + srcBasin.h - 10, p.y1 + 26);
        if (intakeBottomY > p.y1 + 4) {
          ctx.save();
          ctx.strokeStyle = "#4d2d11";
          ctx.lineWidth = 12;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(p.x1, p.y1);
          ctx.lineTo(p.x1, intakeBottomY);
          ctx.stroke();

          ctx.strokeStyle = p.lifting ? "#3ad8f5" : "#8c591e";
          ctx.lineWidth = 6;
          ctx.stroke();

          // Flared bronze intake strainer at bottom of riser
          ctx.fillStyle = "#c98c2b";
          ctx.strokeStyle = "#fff1b8";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(p.x1 - 9, intakeBottomY - 4, 18, 8, 3);
          ctx.fill();
          ctx.stroke();

          // Rising water droplets inside suction riser when P1/P2 lifts water
          if (p.lifting) {
            ctx.fillStyle = "#9cf9ff";
            const span = Math.max(8, intakeBottomY - p.y1);
            for (let d = 0; d < 2; d++) {
              const dy = intakeBottomY - (((state.time * 42 + d * (span * 0.5)) % span));
              ctx.beginPath();
              ctx.arc(p.x1, dy, 2.4, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }
      }
    }

    const dx = p.x2 - p.x1;
    const dy = p.y2 - p.y1;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const isHovered = state.hoverTarget && state.hoverTarget.id === p.id;
    const isSelected = state.selectedId === p.id;
    const isReverse = p.active && (p.dir ?? 1) === -1;
    const isLocked = !p.active && window.PuzzleEngine && window.PuzzleEngine.canActivatePump &&
      !window.PuzzleEngine.canActivatePump(lvl, p).allowed;
    const outCh = getChannel(p.toChannel);
    const isBlocked = Boolean(p.active && outCh && outCh.blocked);
    const vib = p.active && !state.reducedMotion ? Math.sin(state.time * 42 + p.x1) * 0.65 : 0;

    ctx.save();
    ctx.translate(p.x1, p.y1 + vib);
    ctx.rotate(angle);

    if (isSelected) {
      ctx.save();
      ctx.strokeStyle = "#69f5ff";
      ctx.shadowColor = "#69f5ff";
      ctx.shadowBlur = 18;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-5, -18, len + 10, 36, 11);
      ctx.stroke();
      ctx.restore();
    }

    if (p.active || isHovered) {
      ctx.shadowColor = isReverse || isBlocked ? "#e05a47" : p.active ? "#ffd35c" : "#fff1b8";
      ctx.shadowBlur = p.active ? 18 : 10;
    }

    ctx.fillStyle = isReverse || isBlocked
      ? "rgba(140, 42, 32, 0.48)"
      : isLocked
      ? "rgba(42, 24, 24, 0.72)"
      : p.lifting
      ? "rgba(38, 140, 195, 0.42)"
      : "rgba(25, 16, 10, 0.72)";
    ctx.strokeStyle = isReverse || isBlocked
      ? "#ff8b73"
      : isLocked
      ? "#b55d53"
      : p.active
      ? "#ffd35c"
      : theme.stoneLight;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(0, -14, len, 28, 8);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(4, -11, len - 8, 22);
    ctx.clip();

    const spacing = 18;
    const offset = (((p.phase * 12) % spacing) + spacing) % spacing;

    // Turquoise water pockets trapped & lifted between screw helix blades
    if (p.lifting) {
      ctx.fillStyle = "rgba(72, 232, 255, 0.44)";
      for (let x = -spacing + offset; x < len + spacing; x += spacing) {
        ctx.beginPath();
        ctx.ellipse(x + 6, 2, 7.5, 6.5, 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.strokeStyle = isReverse ? "#ff9b7a" : p.active ? "#ffe07d" : "#a8743a";
    ctx.lineWidth = 4;

    for (let x = -spacing + offset; x < len + spacing; x += spacing) {
      // Back-side shadowed helix turn for 3D depth
      ctx.strokeStyle = "rgba(68, 36, 12, 0.55)";
      ctx.beginPath();
      ctx.moveTo(x + 6, -11);
      ctx.lineTo(x - 4, 11);
      ctx.stroke();

      // Front metallic bronze helix blade
      ctx.strokeStyle = isReverse ? "#ff9b7a" : p.active ? "#ffe07d" : "#a8743a";
      ctx.beginPath();
      ctx.moveTo(x, -11);
      ctx.lineTo(x + 11, 11);
      ctx.stroke();
    }
    ctx.restore();

    // Central Bronze Drive Shaft with Specular Highlight
    ctx.strokeStyle = "#8a561a";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.strokeStyle = p.active ? "#fff3c4" : "#d9a44e";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.lineTo(len - 2, -1);
    ctx.stroke();

    // Water Lifting Visuals (Intake swirl -> Rising helical droplets -> Outlet stream)
    if (p.lifting) {
      ctx.fillStyle = "rgba(105, 245, 255, 0.65)";
      ctx.beginPath();
      ctx.arc(4, 0, 5 + Math.sin(state.time * 10) * 1.5, 0, Math.PI * 2);
      ctx.arc(len - 4, 0, 5 + Math.cos(state.time * 10) * 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#8af7ff";
      for (let i = 0; i < 4; i++) {
        const wx = ((((p.phase * 18 + i * (len / 4)) % (len - 16)) + (len - 16)) % (len - 16)) + 8;
        const wy = Math.sin(wx * 0.14 - p.phase) * 6;
        ctx.beginPath();
        ctx.arc(wx, wy, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255, 241, 184, 0.85)";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const arrowX = ((((p.phase * 22) % (len - 24)) + (len - 24)) % (len - 24)) + 12;
      ctx.fillText("▸", arrowX, 0);
    } else if (isReverse) {
      ctx.fillStyle = "rgba(255, 165, 130, 0.9)";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const revX = ((((p.phase * 22) % (len - 24)) + (len - 24)) % (len - 24)) + 12;
      ctx.fillText("◂", revX, 0);
    }

    // Bronze Mechanical End Collars with Rivets, Outlet Spout & Meshing Drive Gears
    // Carved Bronze Water Outlet Spout & Inlet/Outlet Openings
    ctx.fillStyle = "#0e172a";
    ctx.strokeStyle = "#f4c96b";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-2, 0, 3.2, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#8a561a";
    ctx.strokeStyle = "#f4c96b";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(len + 2, -8);
    ctx.lineTo(len + 12, -5);
    ctx.lineTo(len + 10, 7);
    ctx.lineTo(len + 2, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#0e172a";
    ctx.beginPath();
    ctx.ellipse(len + 10.5, 1, 2.4, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glowing turquoise water jet exiting pump spout into connected pipe flange
    if (p.lifting) {
      ctx.fillStyle = "#5cf2ff";
      ctx.fillRect(len + 2, -3.5, 9, 7);
      ctx.fillStyle = "#e0feff";
      ctx.fillRect(len + 2, -1.5, 9, 3);
    }

    // Angled Sandstone & Bronze Mounting Brackets
    ctx.fillStyle = "#5c3919";
    ctx.fillRect(10, 14, 10, 7);
    ctx.fillRect(len - 20, 14, 10, 7);

    const collarGrad = ctx.createLinearGradient(0, -16, 0, 16);
    collarGrad.addColorStop(0, "#ffe89e");
    collarGrad.addColorStop(0.5, "#c98c2b");
    collarGrad.addColorStop(1, "#6b4111");
    ctx.fillStyle = collarGrad;
    ctx.strokeStyle = "#fff1b8";
    ctx.lineWidth = 1.4;
    ctx.fillRect(-3, -16, 9, 32);
    ctx.strokeRect(-3, -16, 9, 32);
    ctx.fillRect(len - 6, -16, 9, 32);
    ctx.strokeRect(len - 6, -16, 9, 32);

    // Collar rivets
    ctx.fillStyle = "#fff1b8";
    [-11, 11].forEach((ry) => {
      ctx.beginPath();
      ctx.arc(1.5, ry, 1.3, 0, Math.PI * 2);
      ctx.arc(len - 1.5, ry, 1.3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Primary Toothed Drive Gear + Secondary Counter-Rotating Pinion
    const drawSmallGear = (gx, gy, gr, teeth, ang) => {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(ang);
      ctx.fillStyle = p.active ? "#c98c2b" : "#5e3d19";
      ctx.strokeStyle = p.active ? "#ffe07d" : "#a8743a";
      ctx.lineWidth = 1.5;
      for (let g = 0; g < teeth; g++) {
        ctx.save();
        ctx.rotate((g / teeth) * Math.PI * 2);
        ctx.fillRect(-1.5, -gr - 2, 3, 3.5);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, gr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = p.active ? "#69f5ff" : "#2b160a";
      ctx.beginPath();
      ctx.arc(0, 0, gr * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawSmallGear(1, -22, 6.5, 8, p.phase * 0.65);
    drawSmallGear(12, -21, 4.5, 6, -p.phase * 0.95);

    if (p.active) {
      ctx.fillStyle = isReverse ? "#ff9b7a" : "#69f5ff";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(isReverse ? "↺" : "↻", -11, -20);
    }

    ctx.restore();

    const mx = (p.x1 + p.x2) / 2;
    const my = (p.y1 + p.y2) / 2 - 26;
    ctx.fillStyle = isLocked ? "#3d1e1e" : p.active ? "#f4c96b" : "#2b1a0e";
    ctx.strokeStyle = isLocked ? "#d96b5b" : isSelected ? "#69f5ff" : "#f4c96b";
    ctx.lineWidth = isSelected ? 2.2 : 1.5;
    ctx.beginPath();
    ctx.arc(mx, my, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = p.active ? "#1c1005" : isLocked ? "#ff9c8a" : "#f4c96b";
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(p.key, mx, my);

    // Clear feedback badge for pump active/inactive, locked, empty, reverse, or blocked state
    const src = getBasin(p.fromBasin);
    const statusTag = isLocked
      ? "LOCKED"
      : isReverse
      ? "CCW REV"
      : p.active && src && src.level <= 0.2
      ? "EMPTY"
      : isBlocked
      ? "BLOCKED"
      : p.active
      ? "ACTIVE"
      : "INACTIVE";
    ctx.fillStyle = isLocked || isBlocked || isReverse
      ? "#ff8b73"
      : p.active && src && src.level <= 0.2
      ? "#ff9c47"
      : p.active
      ? "#69f5ff"
      : "#c2cde6";
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.fillText(statusTag, mx, my - 18);
  });
}

function drawDiverters(ctx, lvl, theme) {
  lvl.diverters.forEach((d) => {
    const isHovered = state.hoverTarget && state.hoverTarget.id === d.id;

    // Connect diverter valve body directly to its pipe T-junction via bronze manifold stem
    const inCh = lvl.channels.find((c) => c.toDiverter === d.id);
    const outCh = lvl.channels.find((c) => c.fromDiverter === d.id);
    const jPt = inCh
      ? inCh.points[inCh.points.length - 1]
      : outCh
      ? outCh.points[0]
      : null;
    if (jPt) {
      ctx.save();
      ctx.strokeStyle = "#5c3919";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(jPt.x, jPt.y);
      ctx.stroke();

      ctx.strokeStyle = theme.accentGold;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Bronze T-Junction Manifold Box on the pipe
      ctx.fillStyle = "#9c631c";
      ctx.strokeStyle = "#fff1b8";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(jPt.x - 11, jPt.y - 11, 22, 22, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    if (isHovered) {
      ctx.shadowColor = "#ffd35c";
      ctx.shadowBlur = 14;
    }

    const valveGrad = ctx.createRadialGradient(d.x - 4, d.y - 4, 2, d.x, d.y, 17);
    valveGrad.addColorStop(0, theme.stoneLight);
    valveGrad.addColorStop(1, theme.stoneDark);
    ctx.fillStyle = valveGrad;
    ctx.strokeStyle = theme.accentGold;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(d.x, d.y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Engraved directional notch ticks on bronze bezel
    [-0.65, 0.65].forEach((ang) => {
      ctx.strokeStyle = "rgba(255, 224, 125, 0.6)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(d.x + Math.sin(ang) * 11, d.y - Math.cos(ang) * 11);
      ctx.lineTo(d.x + Math.sin(ang) * 15, d.y - Math.cos(ang) * 15);
      ctx.stroke();
    });

    const targetAngle = d.state === 0 ? -0.65 : 0.65;
    if (d.animAngle === undefined) d.animAngle = targetAngle;
    const leverAngle = d.animAngle;
    ctx.strokeStyle = "#ffe07d";
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x + Math.sin(leverAngle) * 20, d.y - Math.cos(leverAngle) * 20);
    ctx.stroke();

    // Central brass pivot cap
    ctx.fillStyle = "#c98c2b";
    ctx.beginPath();
    ctx.arc(d.x, d.y, 5, 0, Math.PI * 2);
    ctx.fill();

    // Glowing crystal lever tip
    ctx.fillStyle = "#69f5ff";
    ctx.beginPath();
    ctx.arc(d.x + Math.sin(leverAngle) * 20, d.y - Math.cos(leverAngle) * 20, 4.8, 0, Math.PI * 2);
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
    ctx.fillStyle = `rgba(76, 232, 255, ${alpha * 0.38})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * 1.75, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(205, 252, 255, ${alpha})`;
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

  // Golden Energy Orbs Travelling Between Connected Mechanisms
  state.energyPulses.forEach((ep) => {
    const t = 1 - ep.life / ep.maxLife;
    const x = ep.x1 + (ep.x2 - ep.x1) * t;
    const y = ep.y1 + (ep.y2 - ep.y1) * t - Math.sin(t * Math.PI) * 24;
    ctx.save();
    ctx.shadowColor = "#ffd35c";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#fff1b8";
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Atmospheric Progress Illumination (responds smoothly to worldActivity)
  if (state.worldActivity > 0.05) {
    ctx.save();
    const glowAlpha = state.worldActivity * 0.14;
    const progGlow = ctx.createRadialGradient(CANVAS_W / 2, 220, 40, CANVAS_W / 2, 220, 520);
    progGlow.addColorStop(0, `rgba(105, 245, 255, ${glowAlpha})`);
    progGlow.addColorStop(0.6, `rgba(244, 200, 91, ${glowAlpha * 0.65})`);
    progGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = progGlow;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }

  // Dynamic Wind Ribbons & Temporary Fair Sandstorms
  const we = state.worldEvents;
  if (state.highParticles && state.level) {
    const windSpeedScale = 0.65 + we.windIntensity * 1.15;
    const ribbonAlpha = 0.08 + we.windIntensity * 0.14;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 214, 145, ${ribbonAlpha.toFixed(3)})`;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const wx = ((state.time * (95 + i * 20) * windSpeedScale + i * 240) % (CANVAS_W + 180)) - 140;
      const wy = 140 + i * 75 + Math.sin(state.time * 2 + i) * 12;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 65, wy - 8, wx + 130, wy + 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (we.sandstormAlpha > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(218, 162, 88, ${we.sandstormAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.strokeStyle = `rgba(255, 225, 165, ${(we.sandstormAlpha * 1.8).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 12; i++) {
      const sx = ((state.time * 320 + i * 110) % (CANVAS_W + 140)) - 100;
      const sy = 90 + (i * 43) % 440;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 58, sy + 9);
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
    title: "1. Lower Water Spring",
    body: "Find the lower turquoise spring on the bottom-left. This is the source for the whole network.",
    targetType: "basin",
    targetId: "spring",
  },
  {
    title: "2. Activate Pump 1",
    body: "Click Pump 1 (or press 1) to start the water and lift it into the middle reservoir.",
    targetType: "pump",
    targetId: "p1",
  },
  {
    title: "3. Clear Sand Blockage 1",
    body: "Click Sand Blockage 1 on the upper pipe to clear the sand!",
    targetType: "sand",
    targetId: "sb1",
  },
  {
    title: "4. Activate Pump 2",
    body: "Activate Pump 2 (click it or press 2) to push water into the upper pipe.",
    targetType: "pump",
    targetId: "p2",
  },
  {
    title: "5. Clear Sand Blockage 2",
    body: "Click Sand Blockage 2 on the lower-right channel to open the final route!",
    targetType: "sand",
    targetId: "sb2",
  },
  {
    title: "6. Follow the Water Flow",
    body: "Water is flowing! Watch it travel through every connected bronze pipe toward the well.",
    targetType: "none",
  },
  {
    title: "7. Fill the Reservoir",
    body: "Fill the reservoir to 100% to awaken the Obelisk and complete the level!",
    targetType: "basin",
    targetId: "ob1_basin",
  },
];

function syncLevel1TutorialProgress() {
  if (!state.tutorialActive || state.currentLevelIndex !== 0 || !state.level) return;
  const lvl = state.level;
  const p1 = lvl.pumps.find((p) => p.id === "p1");
  const p2 = lvl.pumps.find((p) => p.id === "p2");
  const sb1 = lvl.sandBlockages && lvl.sandBlockages.find((s) => s.id === "sb1");
  const sb2 = lvl.sandBlockages && lvl.sandBlockages.find((s) => s.id === "sb2");
  const ch3 = lvl.channels && lvl.channels.find((c) => c.id === "ch3");

  let nextStep = state.tutorialStep;
  if (p1 && !p1.active && nextStep < 2) {
    nextStep = Math.max(nextStep, 1);
  } else if (p1 && p1.active && sb1 && !sb1.cleared) {
    nextStep = 2;
  } else if (sb1 && sb1.cleared && p2 && !p2.active) {
    nextStep = 3;
  } else if (p2 && p2.active && sb2 && !sb2.cleared) {
    nextStep = 4;
  } else if (sb2 && sb2.cleared && p2 && p2.active && ch3 && ch3.flow <= 0.2) {
    nextStep = 5;
  } else if (ch3 && ch3.flow > 0.2) {
    nextStep = 6;
  }

  if (nextStep !== state.tutorialStep) {
    state.tutorialStep = nextStep;
    updateTutorialUI();
  }
}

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
  } else if (step.targetType === "sand" && lvl.sandBlockages) {
    const sb = lvl.sandBlockages.find((x) => x.id === step.targetId && !x.cleared);
    if (sb) {
      tx = sb.x;
      ty = sb.y;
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
  if (typeof victoryAutoAdvanceId !== "undefined" && victoryAutoAdvanceId) {
    clearTimeout(victoryAutoAdvanceId);
    victoryAutoAdvanceId = null;
  }
  state.currentLevelIndex = index;
  state.level = cloneLevel(index);
  state.waterParticles = [];
  state.etchParticles = [];
  state.clickRipples = [];
  state.lastEtchedSteps = {};
  state.stuckTimer = 0;
  state.stuckHintShown = false;
  state.levelTime = 0;
  state.hoveredId = null;
  state.finale.active = false;
  const skipFinaleBtn = document.getElementById("btn-skip-finale");
  if (skipFinaleBtn) skipFinaleBtn.classList.add("hidden");
  state.worldEvents.gateMilestoneTriggered = false;
  state.worldEvents.sandstormAlpha = 0;
  state.worldEvents.sandstormActive = false;
  state.worldEvents.energyWaveTimer = 0;
  lastHudCache.pct = -1;
  lastHudCache.resPct = -1;
  lastHudCache.cisterns = "";
  lastHudCache.status = "";
  lastHudCache.telemetry = "";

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

    if (index === 0 && !state.tutorialActive && state.starsEarned[0] === 0) {
      state.tutorialActive = true;
      state.tutorialStep = 0;
      updateTutorialUI();
    } else if (index !== 0 && state.tutorialActive) {
      state.tutorialActive = false;
      updateTutorialUI();
    }

    if (!state.tutorialActive && index >= 0 && index < 5) {
      startLevelTransition(index);
    }
  }
}

function startLevelTransition(index) {
  state.levelTransition.active = true;
  state.levelTransition.levelIndex = index;
  state.levelTransition.timer = 0;
  state.mode = "level_transition";
  const lvl = state.level;
  document.getElementById("level-trans-numeral").textContent = `CHAMBER ${lvl.numeral}`;
  document.getElementById("level-trans-name").textContent = lvl.name;
  document.getElementById("level-trans-objective").textContent = lvl.objective;
  document.getElementById("level-transition-overlay").classList.remove("hidden");
  sound.playLevelTransition(index);
}

function finishLevelTransition() {
  if (!state.levelTransition.active) return;
  state.levelTransition.active = false;
  document.getElementById("level-transition-overlay").classList.add("hidden");
  const idx = state.currentLevelIndex;
  if (!state.tutorialActive && idx < LEVEL_STORIES.length && !state.seenStories.includes(idx)) {
    const st = LEVEL_STORIES[idx];
    state.mode = "story";
    document.getElementById("story-emblem").textContent = st.emblem;
    document.getElementById("story-chapter").textContent = st.chapter;
    document.getElementById("story-inscription").textContent = st.inscription;
    document.getElementById("story-body").textContent = st.body;
    showOverlay("screen-story");
  } else {
    state.mode = "playing";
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

function buildWaterNetwork(lvl) {
  const basinMap = new Map((lvl.basins || []).map((b) => [b.id, b]));
  const channelMap = new Map((lvl.channels || []).map((c) => [c.id, c]));
  const diverterMap = new Map((lvl.diverters || []).map((d) => [d.id, d]));

  const pumpLinks = new Map();
  (lvl.pumps || []).forEach((pump) => {
    const src = basinMap.get(pump.fromBasin);
    const dst = channelMap.get(pump.toChannel);
    if (!src || !dst || !dst.points || dst.points.length < 2) return;
    const geomConnected = Math.hypot(pump.x2 - dst.points[0].x, pump.y2 - dst.points[0].y) <= 12;
    if (geomConnected) {
      pumpLinks.set(pump.id, { src, dst });
    }
  });

  const channelLinks = new Map();
  const hasUpstream = new Set();
  pumpLinks.forEach(({ dst }) => hasUpstream.add(dst.id));

  (lvl.channels || []).forEach((ch) => {
    const link = {
      fromBasin: ch.fromBasin ? basinMap.get(ch.fromBasin) || null : null,
      toDiverter: ch.toDiverter ? diverterMap.get(ch.toDiverter) || null : null,
      toChannel: ch.toChannel ? channelMap.get(ch.toChannel) || null : null,
      toBasin: ch.toBasin ? basinMap.get(ch.toBasin) || null : null,
    };
    if (link.fromBasin) hasUpstream.add(ch.id);
    if (link.toChannel) hasUpstream.add(link.toChannel.id);
    if (link.toDiverter) {
      (lvl.channels || []).forEach((outC) => {
        if (outC.fromDiverter === link.toDiverter.id) hasUpstream.add(outC.id);
      });
    }
    channelLinks.set(ch.id, link);
  });

  (lvl.channels || []).forEach((ch) => {
    ch.disconnected = !hasUpstream.has(ch.id);
  });
  (lvl.pumps || []).forEach((pump) => {
    pump.disconnected = !pumpLinks.has(pump.id);
  });

  lvl._network = { basinMap, channelMap, diverterMap, pumpLinks, channelLinks };
  return lvl._network;
}

function stepWaterTransfer(lvl, stepDt, diffCfg) {
  const net = lvl._network || buildWaterNetwork(lvl);

  lvl.channels.forEach((ch) => {
    ch.flow = 0;
    ch.blocked = false;
    if (ch.fill === undefined) ch.fill = 0;
    if (ch.capacity === undefined) ch.capacity = 32;
  });

  lvl.basins.forEach((b) => {
    b.gaining = false;
    b.draining = false;
    b.overflowing = false;
    b.pressure = b.capacity > 0 ? b.level / b.capacity : 0;
  });

  const springs = lvl.basins.filter((b) => b.isSource);
  springs.forEach((sp) => {
    if (sp.level > 0) {
      sp.level = Math.max(0, sp.level - lvl.evaporationRate * diffCfg.evapMult * stepDt);
    }
  });

  // 1. Pump-driven water transfer (only through explicitly validated network links)
  lvl.pumps.forEach((pump) => {
    const link = net.pumpLinks.get(pump.id);
    const sourceBasin = link ? link.src : null;
    const targetChannel = link ? link.dst : null;
    const dir = pump.dir ?? 1;
    pump.lifting = false;
    if (pump.active) {
      const hasWater = Boolean(sourceBasin && sourceBasin.level > 0.2);
      const pressure = hasWater ? 0.72 + 0.42 * (sourceBasin.level / sourceBasin.capacity) : 0.65;
      const speedScale = 3.5 + (pump.rate / 18) * 3.5 * pressure;
      pump.phase += stepDt * speedScale * dir;

      if (dir === 1 && hasWater && targetChannel) {
        pump.lifting = true;
        const effectiveRate = pump.rate * pressure;
        const transfer = Math.min(sourceBasin.level, effectiveRate * stepDt);
        sourceBasin.level -= transfer;
        sourceBasin.draining = true;
        targetChannel.flow = Math.min(targetChannel.capacity, targetChannel.flow + transfer / stepDt);
      }
    }
  });

  // 2. Gravity-fed multi-reservoir transfer channels
  lvl.channels.forEach((ch) => {
    if (!ch.fromBasin) return;
    const src = lvl.basins.find((b) => b.id === ch.fromBasin);
    if (src && src.level > 0.2) {
      const rate = (ch.gravityRate || 12) * (0.5 + 0.5 * (src.level / src.capacity));
      const transfer = Math.min(src.level, rate * stepDt);
      src.level -= transfer;
      src.draining = true;
      ch.flow = Math.min(ch.capacity, ch.flow + transfer / stepDt);
    }
  });

  // 3. Order-independent multi-hop channel propagation (no teleportation, no array-order bug)
  const propagated = new Set();
  for (let pass = 0; pass < 4; pass++) {
    let progressed = false;
    lvl.channels.forEach((ch) => {
      if (propagated.has(ch.id) || ch.flow <= 0) return;

      if (window.PuzzleEngine) {
        const cond = window.PuzzleEngine.evaluateChannelConditions(lvl, ch);
        if (!cond.allowed) {
          ch.blocked = true;
          ch.blockReason = cond.reason || null;
          ch.flow = 0;
          ch.fill = Math.max(0, ch.fill - stepDt * 4.0);
          propagated.add(ch.id);
          return;
        }
        ch.flow = Math.min(ch.capacity, ch.flow * cond.multiplier);
      }

      if (ch.leakRate && ch.flow > 0) {
        ch.flow *= Math.max(0.2, 1 - ch.leakRate);
      }
      ch.pressure = Math.min(1, ch.flow / Math.max(1, ch.capacity));
      const fillRate = 2.6 + (ch.flow / Math.max(1, ch.capacity)) * 3.4;
      ch.fill = Math.min(1, ch.fill + stepDt * fillRate);
      propagated.add(ch.id);
      progressed = true;

      if (ch.disconnected) {
        ch.flow = 0;
        ch.fill = 0;
        propagated.add(ch.id);
        return;
      }

      if (ch.fill < 0.25) return;

      const cLink = net.channelLinks.get(ch.id);
      if (cLink && cLink.toDiverter) {
        const div = cLink.toDiverter;
        const outChannels = lvl.channels.filter(
          (c) => !c.disconnected && c.fromDiverter === div.id && c.diverterState === div.state
        );
        if (outChannels.length > 0) {
          outChannels.forEach((outCh) => {
            outCh.flow = Math.min(outCh.capacity, outCh.flow + ch.flow / outChannels.length);
          });
        }
      } else if (cLink && cLink.toChannel) {
        const nextCh = cLink.toChannel;
        if (!nextCh.disconnected) {
          nextCh.flow = Math.min(nextCh.capacity, nextCh.flow + ch.flow);
        }
      }
    });
    if (!progressed) break;
  }

  // 4. Drain idle channels & discharge active terminal channels into destination basins
  lvl.channels.forEach((ch) => {
    if (ch.flow <= 0) {
      if (!ch.blocked) ch.fill = Math.max(0, ch.fill - stepDt * 3.2);
      return;
    }
    if (ch.fill < 0.25 || !ch.toBasin) return;
    const dest = lvl.basins.find((b) => b.id === ch.toBasin);
    if (!dest) return;

    const amount = ch.flow * stepDt;
    const space = Math.max(0, dest.capacity - dest.level);
    if (space <= 0.05 && !dest.isOverflow) {
      dest.overflowing = true;
    } else {
      dest.level = Math.min(dest.capacity, dest.level + amount);
      if (amount > 0.005) dest.gaining = true;
    }
  });
}

function emitWaterNetworkEffects(lvl) {
  lvl.pumps.forEach((pump) => {
    if (pump.lifting && Math.random() < 0.35) {
      spawnWaterSplash(pump.x2, pump.y2, 1);
    }
  });
  lvl.channels.forEach((ch) => {
    if (ch.blocked) {
      if (Math.random() < 0.25) {
        spawnWaterSplash(ch.points[0].x, ch.points[0].y + 6, 1);
      }
      if (ch.blockReason && state.time - lastBlockFeedbackTime > 4) {
        lastBlockFeedbackTime = state.time;
        showFeedback(`${ch.blockReason} — water leaking!`);
      }
      return;
    }
    if (ch.flow > 0.2 && ch.fill >= 0.25 && ch.toBasin) {
      const endPt = ch.points[ch.points.length - 1];
      if (Math.random() < 0.45) {
        spawnWaterSplash(endPt.x, endPt.y, 1);
      }
    }
  });
  lvl.basins.forEach((b) => {
    if (b.overflowing) {
      if (Math.random() < 0.3) spawnWaterSplash(b.x + b.w / 2, b.y, 1);
      if (state.time - lastBlockFeedbackTime > 4) {
        lastBlockFeedbackTime = state.time;
        showFeedback("Cistern at capacity — redirect flow to prevent overflow!");
      }
    } else if (b.isOverflow && b.gaining && state.time - lastBlockFeedbackTime > 4) {
      lastBlockFeedbackTime = state.time;
      showFeedback("Water is draining into the Sand Pit — redirect the Diverter!");
    }
  });
}

function updateSimulation(dt) {
  const lvl = state.level;
  if (!lvl) return;

  if (window.PuzzleEngine) {
    window.PuzzleEngine.updateMechanisms(lvl, dt, state.time, (msg) => {
      showFeedback(msg);
      if (msg && msg.includes("Pressure Plate")) sound.playPressurePlate();
      else if (msg && msg.includes("Gate")) sound.playGate(!msg.includes("shut") && !msg.includes("closed"));
    });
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

  // Fixed-substep deterministic water transfer (frame-rate independent)
  const SUBSTEP = 1 / 60;
  let remaining = Math.min(0.05, dt);
  while (remaining > 0.0001) {
    const step = Math.min(SUBSTEP, remaining);
    stepWaterTransfer(lvl, step, diffCfg);
    remaining -= step;
  }
  emitWaterNetworkEffects(lvl);

  const springs = lvl.basins.filter((b) => b.isSource);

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
      focusCameraAt(ob.x, 1.1);
      for (let i = 0; i < 12; i++) {
        spawnEtchSparkle(ob.x, ob.y - ob.height * 0.6);
      }
      if (lvl.gates) {
        lvl.gates.forEach((g) => spawnEnergyPulse(ob.x, ob.y - ob.height * 0.4, g.x, g.y));
      }
      showFeedback("Obelisk Cistern Awakened!");
    }
  });

  updateHUD();

  const overallProgress = totalTargetCap > 0 ? totalTargetFill / totalTargetCap : 0;
  if (overallProgress >= 0.5 && !state.worldEvents.gateMilestoneTriggered) {
    state.worldEvents.gateMilestoneTriggered = true;
    const src = lvl.pumps[0];
    if (src && lvl.gates) {
      lvl.gates.forEach((g) => spawnEnergyPulse(src.x, src.y, g.x, g.y));
    }
    if (lvl.obelisks && src) {
      lvl.obelisks.forEach((ob) => spawnEnergyPulse(src.x, src.y, ob.x, ob.y - 60));
    }
  }
  const anyFlow = lvl.channels.some((c) => c.flow > 0.2) ? 0.55 : 0;
  const targetActivity = Math.min(1, Math.max(overallProgress, anyFlow));
  state.worldActivity += (targetActivity - state.worldActivity) * Math.min(1, dt * 4);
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
  const we = state.worldEvents;
  // Predictable wind intensity cycle (0.20 .. 1.00)
  we.windIntensity = 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(state.time * 0.25));

  // Fair, predictable temporary sandstorm gusts in challenging chambers (visual only)
  const isStormLevel = state.level && ["aqueduct", "sanctum", "celestialOasis"].includes(state.level.themeKey);
  const stormTrigger = isStormLevel && state.mode === GAME_STATES.PLAYING && Math.sin(state.time * 0.22) > 0.68;
  if (stormTrigger && !we.sandstormActive) {
    we.sandstormActive = true;
    showFeedback("Desert wind gust sweeping across the chamber...");
  } else if (!stormTrigger) {
    we.sandstormActive = false;
  }
  const targetStormAlpha = stormTrigger ? 0.16 : 0;
  we.sandstormAlpha += (targetStormAlpha - we.sandstormAlpha) * Math.min(1, dt * 1.8);

  // Periodic magical energy waves illuminating connected mechanisms
  if (state.mode === GAME_STATES.PLAYING && state.worldActivity > 0.25 && state.level) {
    we.energyWaveTimer += dt;
    if (we.energyWaveTimer >= 5.5) {
      we.energyWaveTimer = 0;
      const activePump = state.level.pumps.find((p) => p.active);
      const targetMech = (state.level.diverters && state.level.diverters[0]) ||
        (state.level.gates && state.level.gates[0]) ||
        (state.level.obelisks && state.level.obelisks[0]);
      if (activePump && targetMech) {
        spawnEnergyPulse(activePump.x, activePump.y, targetMech.x, targetMech.y);
      }
    }
  }

  state.clouds.forEach((c) => {
    c.x += c.speed * (0.65 + we.windIntensity * 0.85) * dt;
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
    m.x += (m.vx + we.windIntensity * 12) * dt;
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
    if (p.gravity) p.vy += p.gravity * dt;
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
    if (p.gravity) p.vy += p.gravity * dt;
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

  for (let i = state.energyPulses.length - 1; i >= 0; i--) {
    const ep = state.energyPulses[i];
    ep.life -= dt;
    if (ep.life <= 0) {
      state.energyPulses[i] = state.energyPulses[state.energyPulses.length - 1];
      state.energyPulses.pop();
    }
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

function spawnEnergyPulse(x1, y1, x2, y2) {
  if (state.energyPulses.length > 24) return;
  state.energyPulses.push({ x1, y1, x2, y2, life: 0.45, maxLife: 0.45 });
}

function focusCameraAt(worldX, duration = 0.9, zoomAmount = 1.022) {
  if (state.reducedMotion) return;
  state.cameraFocus.offsetX = ((worldX / CANVAS_W) - 0.5) * -30;
  state.cameraFocus.targetZoom = Math.min(1.035, Math.max(1, zoomAmount));
  state.cameraFocus.timer = duration;
}

function getAllInteractives() {
  const lvl = state.level;
  if (!lvl) return [];
  const list = [];

  lvl.pumps.forEach((p) => {
    const locked = !p.active && window.PuzzleEngine && window.PuzzleEngine.canActivatePump &&
      !window.PuzzleEngine.canActivatePump(lvl, p).allowed;
    const isRev = p.active && (p.dir ?? 1) === -1;
    list.push({
      type: "pump",
      id: p.id,
      label: `Screw ${p.key}`,
      status: locked ? "LOCKED" : isRev ? "REVERSE" : p.active ? "ON" : "OFF",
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
    if (!item.obj.active && window.PuzzleEngine && window.PuzzleEngine.canActivatePump) {
      const seqCheck = window.PuzzleEngine.canActivatePump(state.level, item.obj);
      if (!seqCheck.allowed) {
        sound.playGameOver();
        spawnClickRipple(item.x, item.y, "#e05a47");
        showFeedback(seqCheck.message);
        renderControlPanel();
        return;
      }
    }
    item.obj.active = !item.obj.active;
    if (item.obj.dir === undefined) item.obj.dir = 1;
    sound.playPumpToggle(item.obj.active);
    spawnClickRipple(item.x, item.y, item.obj.active ? "#ffd35c" : "#69f5ff");
    if (item.obj.linkedPumpId && state.level && state.level.pumps) {
      const lp = state.level.pumps.find((p) => p.id === item.obj.linkedPumpId);
      if (lp) {
        lp.active = item.obj.active;
        spawnEnergyPulse(item.x, item.y, (lp.x1 + lp.x2) / 2, (lp.y1 + lp.y2) / 2);
      }
    }
    const seqBonus = item.obj.active && (item.obj.requiresBasin || item.obj.requiresPumpId);
    showFeedback(seqBonus ? `Correct sequence! ${item.label} activated` : `${item.label} ${item.obj.active ? "activated" : "stopped"}`);
  } else if (item.type === "diverter") {
    item.obj.state = item.obj.state === 0 ? 1 : 0;
    sound.playDiverter();
    spawnClickRipple(item.x, item.y, "#69f5ff");
    showFeedback(`${item.label} switched to ${item.obj.labels[item.obj.state]}`);
  } else if (window.PuzzleEngine) {
    const res = window.PuzzleEngine.handleMechanismClick(state.level, item.x, item.y);
    if (res.handled) {
      if (res.soundType === "error") sound.playGameOver();
      else if (res.soundType === "clear" || res.soundType === "chip") {
        sound.playClick();
        spawnSandBurst(item.x, item.y);
      } else if (res.soundType === "switch" || res.soundType === "diverter") sound.playDiverter();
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

  if (selected && selected.type === "pump") {
    const dirBtn = document.createElement("button");
    dirBtn.type = "button";
    dirBtn.className = "mech-btn";
    const isCw = (selected.obj.dir ?? 1) === 1;
    dirBtn.textContent = isCw ? `↻ ${selected.label}: CW (Lift)` : `↺ ${selected.label}: CCW (Rev)`;
    dirBtn.title = "Toggle clockwise / anticlockwise rotation (Key: D)";
    dirBtn.addEventListener("click", () => {
      selected.obj.dir = isCw ? -1 : 1;
      sound.playDiverter();
      spawnClickRipple(selected.x, selected.y, selected.obj.dir === 1 ? "#69f5ff" : "#e05a47");
      showFeedback(
        selected.obj.dir === 1
          ? `${selected.label} set to Clockwise (Forward Lift)`
          : `${selected.label} set to Anticlockwise (No Lift)`
      );
      renderControlPanel();
    });
    container.appendChild(dirBtn);
  }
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
        focusCameraAt(pos.x, 1.0);
        for (let i = 0; i < 10; i++) spawnEtchSparkle(pos.x, pos.y);
        if (mechRes.secretId && !state.discoveredSecrets.includes(mechRes.secretId)) {
          state.discoveredSecrets.push(mechRes.secretId);
          saveProgress();
        }
        if (state.level && state.level.secretChambers) {
          state.level.secretChambers.forEach((sc) => {
            if (sc.runeId === mechRes.secretId) {
              spawnClickRipple(sc.x, sc.y, "#ffe07d");
              for (let i = 0; i < 8; i++) spawnEtchSparkle(sc.x, sc.y);
            }
          });
        }
        if (mechRes.relicId && !state.collectedRelics.includes(mechRes.relicId)) {
          state.collectedRelics.push(mechRes.relicId);
          if (state.collectedRelics.length >= RELICS.length) {
            unlockAchievement("secret_seeker");
          }
          saveProgress();
        }
        if (mechRes.storyClue) {
          setTimeout(() => {
            if (state.mode === "playing") showFeedback(mechRes.storyClue);
          }, 2200);
        }
      } else if (mechRes.soundType === "switch" || mechRes.soundType === "diverter") {
        sound.playDiverter();
        if (state.level && state.level.gates) {
          let anyOpen = false;
          state.level.gates.forEach((g) => {
            if (g.open) {
              anyOpen = true;
              spawnEnergyPulse(pos.x, pos.y, g.x, g.y);
            }
          });
          if (mechRes.soundType === "switch" && state.level.gates.length) {
            sound.playGate(anyOpen);
          }
        }
      } else if (mechRes.soundType === "clear" || mechRes.soundType === "chip") {
        sound.playClick();
        spawnSandBurst(pos.x, pos.y);
      } else sound.playClick();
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
  state.pointer.x = pos.x;
  state.pointer.y = pos.y;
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

  if (state.mode === "level_transition") {
    if (e.key === " " || e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      sound.playClick();
      finishLevelTransition();
    }
    return;
  }

  if (state.mode === "showcase") {
    if (e.key === "Escape") {
      e.preventDefault();
      exitShowcaseMode();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      sound.playClick();
      loadShowcaseSlide((state.showcase.slideIndex + 1) % SHOWCASE_SLIDES.length);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      sound.playClick();
      loadShowcaseSlide((state.showcase.slideIndex - 1 + SHOWCASE_SLIDES.length) % SHOWCASE_SLIDES.length);
    } else if (e.key === " ") {
      e.preventDefault();
      toggleShowcasePause();
    }
    return;
  }

  if (state.mode === "intro") {
    if (!state.opening.audioStarted) {
      state.opening.audioStarted = true;
      sound.playOpeningCinematic();
    }
    if (e.key === "Escape") {
      e.preventDefault();
      finishIntro();
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!state.opening.titleShown) jumpToOpeningTitle();
      else finishIntro();
    }
    return;
  }

  if (state.mode === "story") {
    if (e.key === " " || e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      finishStoryScene();
    }
    return;
  }

  if (state.mode === "finale") {
    if (e.key === " " || e.key === "Enter" || e.key === "Escape") {
      e.preventDefault();
      sound.playClick();
      finishFinale();
    }
    return;
  }

  if (e.key === "p" || e.key === "P" || e.key === "Escape") {
    const confirmOpen = document.getElementById("screen-confirm").classList.contains("active");
    const settingsOpen = document.getElementById("screen-settings").classList.contains("active");
    if (e.key === "Escape" && confirmOpen) {
      e.preventDefault();
      document.getElementById("btn-confirm-no").click();
      return;
    }
    if (e.key === "Escape" && settingsOpen) {
      e.preventDefault();
      document.getElementById("btn-settings-back").click();
      return;
    }
    if (confirmOpen || settingsOpen) return;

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

  // Toggle pump rotation direction (D key)
  if ((e.key === "d" || e.key === "D") && state.selectedId) {
    const items = getAllInteractives();
    const sel = items.find((i) => i.id === state.selectedId && i.type === "pump");
    if (sel) {
      e.preventDefault();
      sel.obj.dir = (sel.obj.dir ?? 1) * -1;
      sound.playDiverter();
      spawnClickRipple(sel.x, sel.y, sel.obj.dir === 1 ? "#69f5ff" : "#e05a47");
      showFeedback(
        sel.obj.dir === 1
          ? `${sel.label} set to Forward Lift`
          : `${sel.label} set to Reverse (No Water Lift — press D to restore)`
      );
      renderControlPanel();
      return;
    }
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

const lastHudCache = { pct: -1, resPct: -1, cisterns: "", status: "", telemetry: "" };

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
        return `<span class="cistern-chip ${bPct >= 99 ? "is-full" : ""}">C${idx + 1}: ${bPct}%<span class="cistern-chip-bar" style="width:${bPct}%"></span></span>`;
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

  const dotsEl = document.getElementById("hud-level-dots");
  if (dotsEl) {
    const dotsHtml = LEVELS.slice(0, 5)
      .map((l, idx) => {
        const cls = idx === state.currentLevelIndex
          ? "is-current"
          : (state.starsEarned[idx] || 0) > 0
          ? "is-done"
          : "";
        return `<span class="hud-lvl-dot ${cls}" title="${l.numeral}. ${l.name}">${l.numeral}</span>`;
      })
      .join("");
    if (lastHudCache.dots !== dotsHtml) {
      lastHudCache.dots = dotsHtml;
      dotsEl.innerHTML = dotsHtml;
    }
  }

  syncLevel1TutorialProgress();

  const anyBlocked = lvl.channels.some((c) => c.blocked);
  const anyFlowing = lvl.channels.some((c) => c.flow > 0.2);
  const statusEl = document.getElementById("hud-puzzle-status");
  if (statusEl) {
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

  // Live Ancient Engineering Telemetry (100% real simulation values)
  const pumpEl = document.getElementById("hud-pump-telemetry");
  const chanEl = document.getElementById("hud-channel-telemetry");
  const gateEl = document.getElementById("hud-gate-telemetry");
  const alertEl = document.getElementById("hud-alert-telemetry");
  if (pumpEl && chanEl && gateEl && alertEl) {
    const selPump = lvl.pumps.find((p) => p.id === state.selectedId) ||
      lvl.pumps.find((p) => p.active) ||
      lvl.pumps[0];
    let pumpTxt = "⚙ Pump: None";
    let pumpWarn = false;
    let pumpActive = false;
    let chanTxt = "💧 Flow: 0.0 u/s";

    if (selPump) {
      const dir = selPump.dir ?? 1;
      const locked = !selPump.active && window.PuzzleEngine && window.PuzzleEngine.canActivatePump &&
        !window.PuzzleEngine.canActivatePump(lvl, selPump).allowed;
      if (locked) {
        pumpTxt = `⚙ Screw ${selPump.key}: LOCKED`;
        pumpWarn = true;
      } else if (selPump.active && dir === -1) {
        pumpTxt = `⚙ Screw ${selPump.key}: ◂ REVERSE (No Lift)`;
        pumpWarn = true;
      } else if (selPump.lifting) {
        pumpTxt = `⚙ Screw ${selPump.key}: ▸ LIFTING`;
        pumpActive = true;
      } else if (selPump.active) {
        pumpTxt = `⚙ Screw ${selPump.key}: DRY SOURCE`;
        pumpWarn = true;
      } else {
        pumpTxt = `⚙ Screw ${selPump.key}: INACTIVE`;
      }

      const ch = lvl.channels.find((c) => c.id === selPump.toChannel);
      if (ch) {
        const dest = ch.toBasin || ch.toDiverter || ch.toChannel || "outlet";
        const pPct = Math.round((ch.pressure || 0) * 100);
        chanTxt = ch.blocked
          ? `💧 ${ch.id} → ${dest}: BLOCKED`
          : `💧 ${ch.id} → ${dest}: ${ch.flow.toFixed(1)} u/s (${pPct}% P)`;
      }
    }

    let gateTxt = "⛩ Gates: None";
    let gateWarn = false;
    let gateActive = false;
    if (lvl.gates && lvl.gates.length > 0) {
      const openCount = lvl.gates.filter((g) => g.open).length;
      const closedCount = lvl.gates.length - openCount;
      const timedOpen = lvl.gates.find((g) => g.open && g.timed && g.timer > 0);
      gateTxt = timedOpen
        ? `⛩ Gates: ${openCount} Open (${Math.ceil(timedOpen.timer)}s) / ${closedCount} Closed`
        : `⛩ Gates: ${openCount} Open / ${closedCount} Closed`;
      gateActive = openCount > 0;
      gateWarn = openCount === 0;
    }

    const anyOverflow = lvl.basins.some((b) => b.overflowing);
    const anyLeak = lvl.channels.some((c) => c.leakRate && c.flow > 0.2) ||
      lvl.basins.some((b) => b.leakRate && b.level > 0.2);
    const highPressure = lvl.channels.some((c) => (c.pressure || 0) >= 0.7);
    let alertTxt = "✦ Network Nominal";
    let alertWarn = false;
    if (anyOverflow) {
      alertTxt = "⚠ Cistern Overflow!";
      alertWarn = true;
    } else if (anyBlocked) {
      alertTxt = "⚠ Channel Blocked";
      alertWarn = true;
    } else if (anyLeak) {
      alertTxt = "⚠ Water Leakage Detected";
      alertWarn = true;
    } else if (highPressure) {
      alertTxt = "⚡ High Channel Pressure";
    }

    const telKey = `${pumpTxt}|${chanTxt}|${gateTxt}|${alertTxt}`;
    if (lastHudCache.telemetry !== telKey) {
      lastHudCache.telemetry = telKey;
      pumpEl.textContent = pumpTxt;
      pumpEl.className = `eng-chip${pumpWarn ? " is-warn" : pumpActive ? " is-active" : ""}`;
      chanEl.textContent = chanTxt;
      chanEl.className = `eng-chip${anyFlowing ? " is-active" : ""}`;
      gateEl.textContent = gateTxt;
      gateEl.className = `eng-chip${gateWarn ? " is-warn" : gateActive ? " is-active" : ""}`;
      alertEl.textContent = alertTxt;
      alertEl.className = `eng-chip${alertWarn ? " is-warn" : " is-nominal"}`;
    }
  }
}

let victoryAutoAdvanceId = null;

function triggerVictory(remainingSpring) {
  if (state.mode === "showcase") return;
  if (victoryAutoAdvanceId) {
    clearTimeout(victoryAutoAdvanceId);
    victoryAutoAdvanceId = null;
  }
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

  const victoryTitleEl = document.getElementById("victory-title");
  if (victoryTitleEl) {
    victoryTitleEl.textContent = isFinal ? "THE ETERNAL OBELISK HAS BEEN RESTORED!" : "LEVEL COMPLETED";
  }

  const restartCampBtn = document.getElementById("btn-restart-campaign");
  const finalSummaryEl = document.getElementById("final-chambers-summary");
  if (isFinal) {
    restartCampBtn.classList.remove("hidden");
    finalSummaryEl.classList.remove("hidden");
    const rows = LEVELS.slice(0, 5)
      .map((l, idx) => {
        const s = state.starsEarned[idx] || 0;
        return `<div class="final-summary-row"><span>${l.numeral}. ${l.name}</span><span class="final-summary-stars">${"★".repeat(s) + "☆".repeat(3 - s)}</span></div>`;
      })
      .join("");
    finalSummaryEl.innerHTML = `${rows}
      <div class="final-summary-row" style="margin-top:6px; border-top:1px solid rgba(244,200,91,0.3); padding-top:6px;">
        <span>Ancient Relics: ${state.collectedRelics.length}/${RELICS.length}</span>
        <span>Achievements: ${state.unlockedAchievements.length}/${ACHIEVEMENTS.length}</span>
      </div>`;
  } else {
    restartCampBtn.classList.add("hidden");
    finalSummaryEl.classList.add("hidden");
  }

  const isCitadel = state.currentLevelIndex === 2;
  const isLabyrinth = state.currentLevelIndex === 3;
  const nextLvl = !isFinal && state.currentLevelIndex + 1 < 5 ? LEVELS[state.currentLevelIndex + 1] : null;
  document.getElementById("victory-summary").textContent = isFinal
    ? "THE ETERNAL OBELISK HAS BEEN RESTORED! All Sacred Obelisks blaze across the Eternal Kingdom!"
    : nextLvl
    ? `Chamber ${state.level.numeral} completed (${Math.round(remainingSpring)}% reserve). Advancing to ${nextLvl.numeral}. ${nextLvl.name}...`
    : `Chamber ${state.level.numeral} awakened with ${Math.round(remainingSpring)}% spring reserve remaining.`;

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

  const bonusEl = document.getElementById("victory-bonus");
  if (bonusEl && window.PuzzleEngine) {
    const sec = window.PuzzleEngine.evaluateSecondaryObjective(state.level, remainingSpring);
    const ch = LEVEL_CHALLENGES[state.currentLevelIndex];
    const earnedMedal = ch && state.levelTime <= ch.maxTime && remainingSpring >= ch.minReserve;
    if (earnedMedal && state.currentLevelIndex < 5) {
      state.challengeMedals[state.currentLevelIndex] = true;
    }
    const secretsFound = state.level && state.level.secretRunes
      ? state.level.secretRunes.filter((r) => r.unlocked).length
      : 0;
    const secretsTotal = state.level && state.level.secretRunes ? state.level.secretRunes.length : 0;

    const parts = [];
    parts.push(`⏱ Time: ${state.levelTime.toFixed(1)}s (Best: ${state.bestRecords[state.currentLevelIndex].bestTime}s)`);
    if (sec) {
      parts.push(sec.completed ? `✦ Bonus: ${sec.label}` : `○ Bonus: ${sec.label}`);
      if (sec.completed && state.currentLevelIndex < 5) {
        state.bonusCompleted[state.currentLevelIndex] = true;
        unlockAchievement("bonus_master");
      }
    }
    if (secretsTotal > 0) {
      parts.push(`◈ Secrets: ${secretsFound}/${secretsTotal}`);
    }
    parts.push(`🏆 Achievements: ${state.unlockedAchievements.length}/${ACHIEVEMENTS.length}`);
    if (ch) {
      parts.push(
        state.challengeMedals[state.currentLevelIndex]
          ? `🏅 Medal: ${ch.title}`
          : `○ Trial: ${ch.goalText}`
      );
    }
    bonusEl.classList.remove("hidden");
    bonusEl.innerHTML = parts.join(" &nbsp;|&nbsp; ");
  }
  state.activeChallenge = null;
  saveProgress();

  if (isFinal) {
    sound.playFinalAwakening();
    state.mode = "finale";
    state.finale.active = true;
    state.finale.timer = 0;
    document.getElementById("btn-skip-finale").classList.remove("hidden");
    document.getElementById("objective-toast").classList.add("hidden");
    focusCameraAt(560, 2.5);
  } else {
    sound.playVictory();
    if (state.level && state.level.obelisks && state.level.obelisks.length > 0) {
      focusCameraAt(state.level.obelisks[0].x, 1.1);
    }
    setTimeout(() => {
      if (state.mode === "victory") {
        showOverlay("screen-victory");
      }
    }, 550);
    const nextIdx = state.currentLevelIndex + 1;
    if (nextIdx < 5) {
      victoryAutoAdvanceId = setTimeout(() => {
        if (state.mode === "victory" && state.currentLevelIndex === nextIdx - 1) {
          transitionTo(() => {
            showOverlay(null);
            loadLevel(nextIdx, true);
          });
        }
      }, 3000);
    }
  }
}

function triggerGameOver() {
  if (state.mode === "showcase") return;
  state.mode = "gameover";
  sound.stopAmbience();
  sound.playGameOver();
  showOverlay("screen-gameover");
}

let achTimerId = null;
function unlockAchievement(id) {
  if (state.mode === "showcase") return;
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
  if (state.mode === "showcase") return;
  try {
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        unlockedLevel: state.unlockedLevel,
        starsEarned: state.starsEarned,
        collectedRelics: state.collectedRelics,
        discoveredSecrets: state.discoveredSecrets,
        unlockedAchievements: state.unlockedAchievements,
        bonusCompleted: state.bonusCompleted,
        challengeMedals: state.challengeMedals,
        bestRecords: state.bestRecords,
        difficulty: state.difficulty,
        reducedMotion: state.reducedMotion,
        activateAltKeys: state.activateAltKeys,
        soundEnabled: sound.enabled,
        soundVolume: sound.volume,
        ambienceVolume: sound.ambienceVolume,
        seenStories: state.seenStories,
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
    if (Array.isArray(data.discoveredSecrets)) {
      state.discoveredSecrets = data.discoveredSecrets;
    }
    if (Array.isArray(data.unlockedAchievements)) {
      state.unlockedAchievements = data.unlockedAchievements;
    }
    if (Array.isArray(data.bonusCompleted)) {
      state.bonusCompleted = data.bonusCompleted;
    }
    if (Array.isArray(data.challengeMedals)) {
      state.challengeMedals = data.challengeMedals;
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
    if (Array.isArray(data.seenStories)) {
      state.seenStories = data.seenStories;
    }
  } catch (e) {}
}

function buildChallengesScreen() {
  const grid = document.getElementById("challenges-grid");
  if (!grid) return;
  grid.innerHTML = "";
  LEVEL_CHALLENGES.forEach((ch) => {
    const unlocked = ch.levelIndex <= state.unlockedLevel;
    const earned = Boolean(state.challengeMedals[ch.levelIndex]);
    const rec = state.bestRecords[ch.levelIndex];
    const card = document.createElement("div");
    card.className = "gallery-card" + (unlocked ? "" : " is-locked");
    card.innerHTML = `
      <span class="gallery-icon">${earned ? "🏅" : unlocked ? "⚔" : "🔒"}</span>
      <div class="gallery-info">
        <strong>Chamber ${LEVELS[ch.levelIndex].numeral}: ${ch.title} ${earned ? "(MEDAL EARNED)" : ""}</strong>
        <p>${ch.goalText}${rec ? ` · Best: ${rec.bestTime}s (${rec.bestReserve}%)` : ""}</p>
        ${unlocked ? `<button type="button" class="btn-royal btn-small" style="margin-top:6px;">Start Challenge</button>` : ""}
      </div>
    `;
    const btn = card.querySelector("button");
    if (btn) {
      btn.addEventListener("click", () => {
        sound.playClick();
        state.activeChallenge = ch.levelIndex;
        transitionTo(() => {
          showOverlay(null);
          loadLevel(ch.levelIndex, true);
        });
      });
    }
    grid.appendChild(card);
  });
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
  const symbols = ["☥", "◈", "𓂀", "△", "✦", "⚙"];

  LEVELS.forEach((lvl, idx) => {
    const isDemo = lvl.numeral === "DEMO";
    const isLocked = !isDemo && idx > state.unlockedLevel;
    const stars = state.starsEarned[idx];
    const diffLabel = difficulties[idx] || "Challenge";
    const sym = symbols[idx] || "◈";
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
        <span class="level-card-num">${sym} Chamber ${lvl.numeral}</span>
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

function finishStoryScene() {
  if (state.mode !== "story") return;
  sound.playClick();
  if (!state.seenStories.includes(state.currentLevelIndex)) {
    state.seenStories.push(state.currentLevelIndex);
    saveProgress();
  }
  state.mode = "playing";
  showOverlay(null);
}

const SHOWCASE_SLIDES = [
  {
    tag: "MECHANIC I · SCREW PUMP",
    title: "Archimedes Screw-Pump Rotation",
    caption: "Bronze helical screw pumps rotate smoothly to lift living turquoise water from the oasis spring into elevated stone channels.",
    levelIndex: 0,
    setup(lvl) {
      const p = lvl.pumps[0];
      if (p) {
        p.active = true;
        return { x: p.x, y: p.y, r: 62 };
      }
      return { x: 260, y: 360, r: 60 };
    },
  },
  {
    tag: "MECHANIC II · HYDRAULICS",
    title: "Water Movement Through Channels",
    caption: "Real-time hydraulic simulation drives flowing water particles, surface ripples, and diverter routing across golden aqueducts.",
    levelIndex: 1,
    setup(lvl) {
      if (lvl.pumps[0]) lvl.pumps[0].active = true;
      if (lvl.pumps[1]) lvl.pumps[1].active = true;
      const ch = lvl.channels[1] || lvl.channels[0];
      if (ch) {
        return { x: (ch.x1 + ch.x2) / 2, y: (ch.y1 + ch.y2) / 2, r: 74 };
      }
      return { x: 480, y: 310, r: 74 };
    },
  },
  {
    tag: "MECHANIC III · GATES & SWITCHES",
    title: "Interactive Gates and Switches",
    caption: "Ancient stone gates seal or open aqueduct paths; activating bronze switches sends golden energy pulses to unlock the flow.",
    levelIndex: 2,
    setup(lvl) {
      if (lvl.pumps[0]) lvl.pumps[0].active = true;
      if (lvl.gates && lvl.gates[0]) lvl.gates[0].open = true;
      if (lvl.switches && lvl.switches[0]) lvl.switches[0].active = true;
      const g = (lvl.gates && lvl.gates[0]) || (lvl.switches && lvl.switches[0]);
      if (g) return { x: g.x, y: g.y, r: 62 };
      return { x: 540, y: 300, r: 62 };
    },
  },
  {
    tag: "MECHANIC IV · OBELISK ETCHING",
    title: "Cistern Filling & Obelisk Awakening",
    caption: "As target cisterns fill with turquoise water, golden hieroglyphic runes ignite up the obelisk until the capstone awakens.",
    levelIndex: 0,
    setup(lvl) {
      lvl.pumps.forEach((p) => { p.active = true; });
      const targetBasin = lvl.basins[lvl.basins.length - 1];
      if (targetBasin) {
        targetBasin.level = Math.max(targetBasin.level, targetBasin.capacity * 0.65);
        targetBasin.visualLevel = targetBasin.level;
        return { x: targetBasin.x + targetBasin.w / 2, y: targetBasin.y + targetBasin.h / 2, r: 76 };
      }
      return { x: 860, y: 360, r: 76 };
    },
  },
  {
    tag: "MECHANIC V · HAZARDS",
    title: "Environmental Hazards & Guardians",
    caption: "Sand-drain fissures, timed seals, and Anubis guardian barriers challenge engineers to route water cleanly without waste.",
    levelIndex: 2,
    setup(lvl) {
      if (lvl.pumps[0]) lvl.pumps[0].active = true;
      const hz = (lvl.hazards && lvl.hazards[0]) || (lvl.gates && lvl.gates[0]);
      if (hz) return { x: hz.x, y: hz.y, r: 66 };
      return { x: 640, y: 350, r: 66 };
    },
  },
  {
    tag: "MECHANIC VI · ANCIENT MECHANISMS",
    title: "Pressure Plates & Synchronized Locks",
    caption: "Multi-stage temple mechanisms respond dynamically to water pressure, diverter angles, and synchronized screw activations.",
    levelIndex: 5,
    setup(lvl) {
      if (lvl.pumps[0]) lvl.pumps[0].active = true;
      if (lvl.pumps[1]) lvl.pumps[1].active = true;
      const pp = (lvl.pressurePlates && lvl.pressurePlates[0]) || (lvl.diverters && lvl.diverters[0]) || lvl.pumps[0];
      if (pp) return { x: pp.x, y: pp.y, r: 66 };
      return { x: 560, y: 320, r: 66 };
    },
  },
  {
    tag: "MECHANIC VII · COLLECTIBLES",
    title: "Hidden Relics & Achievements",
    caption: "Each chamber conceals a sacred artifact—discovering relics and mastering bonus goals unlocks gallery lore and royal awards (disabled in Showcase).",
    levelIndex: 1,
    setup(lvl) {
      const rel = (lvl.relics && lvl.relics[0]) || (lvl.obelisks && lvl.obelisks[0]);
      if (rel) return { x: rel.x, y: rel.y, r: 54 };
      return { x: 760, y: 240, r: 54 };
    },
  },
  {
    tag: "WORLD TOUR · 5 ENVIRONMENTS",
    title: "Five Distinct Fantasy Environments",
    caption: "Explore all five atmospheric kingdoms—from the Forgotten Oasis to the Celestial Eternal Obelisk—using the environment pills below.",
    levelIndex: 4,
    showEnvPills: true,
    setup(lvl) {
      lvl.pumps.forEach((p, i) => { if (i < 3) p.active = true; });
      const ob = (lvl.obelisks && lvl.obelisks[1]) || (lvl.obelisks && lvl.obelisks[0]);
      if (ob) return { x: ob.x, y: ob.y - ob.height * 0.45, r: 88 };
      return { x: 560, y: 260, r: 88 };
    },
  },
];

function startShowcaseMode() {
  state.showcase.active = true;
  state.showcase.paused = false;
  state.showcase.slideIndex = 0;
  state.mode = "showcase";
  document.getElementById("hud-bar").classList.add("hidden");
  document.getElementById("control-panel").classList.add("hidden");
  document.getElementById("objective-toast").classList.add("hidden");
  document.getElementById("showcase-overlay").classList.remove("hidden");
  showOverlay(null);
  loadShowcaseSlide(0);
}

function loadShowcaseSlide(idx, customEnvIdx = null) {
  if (state.mode !== "showcase") return;
  const slide = SHOWCASE_SLIDES[idx];
  if (!slide) return;
  state.showcase.slideIndex = idx;
  state.showcase.paused = false;
  const pauseBtn = document.getElementById("btn-showcase-pause");
  if (pauseBtn) pauseBtn.textContent = "❚❚ Pause";

  const targetLevelIdx = customEnvIdx !== null ? customEnvIdx : slide.levelIndex;
  state.showcase.envIndex = targetLevelIdx;
  loadLevel(targetLevelIdx, false);
  state.mode = "showcase";

  const focus = slide.setup ? slide.setup(state.level) : { x: 560, y: 300, r: 64 };
  state.showcase.targetX = focus.x;
  state.showcase.targetY = focus.y;
  state.showcase.targetRadius = focus.r || 64;
  focusCameraAt(focus.x, 2.2);
  sound.startAmbience(state.level.themeKey);

  document.getElementById("showcase-slide-counter").textContent = `SLIDE ${idx + 1} / ${SHOWCASE_SLIDES.length}`;
  document.getElementById("showcase-tag").textContent = slide.tag;
  document.getElementById("showcase-title").textContent = slide.title;
  document.getElementById("showcase-caption").textContent = slide.caption;

  const pillsWrap = document.getElementById("showcase-env-pills");
  if (pillsWrap) {
    if (slide.showEnvPills) {
      pillsWrap.classList.remove("hidden");
      pillsWrap.querySelectorAll(".showcase-env-pill").forEach((btn) => {
        const bIdx = Number(btn.getAttribute("data-env-idx"));
        btn.classList.toggle("is-active", bIdx === targetLevelIdx);
      });
    } else {
      pillsWrap.classList.add("hidden");
    }
  }
}

function toggleShowcasePause() {
  if (state.mode !== "showcase") return;
  sound.playClick();
  state.showcase.paused = !state.showcase.paused;
  const btn = document.getElementById("btn-showcase-pause");
  if (btn) btn.textContent = state.showcase.paused ? "▶ Resume" : "❚❚ Pause";
}

function exitShowcaseMode() {
  if (state.mode !== "showcase") return;
  sound.playClick();
  state.showcase.active = false;
  state.showcase.paused = false;
  sound.stopAmbience();
  document.getElementById("showcase-overlay").classList.add("hidden");
  transitionTo(() => {
    state.mode = "title";
    loadLevel(4, false);
    showOverlay("screen-title");
  });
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

  document.addEventListener("mouseover", (e) => {
    if (e.target && e.target.closest && e.target.closest(".btn-royal, .icon-btn, .mech-btn, .level-card")) {
      sound.playHover();
    }
  });

  document.getElementById("btn-intro-begin").addEventListener("click", finishIntro);
  document.getElementById("btn-intro-skip").addEventListener("click", finishIntro);
  document.getElementById("screen-intro").addEventListener("pointerdown", () => {
    if (state.mode === "intro" && !state.opening.audioStarted) {
      state.opening.audioStarted = true;
      sound.playOpeningCinematic();
    }
  });
  document.getElementById("btn-story-continue").addEventListener("click", finishStoryScene);
  document.getElementById("btn-story-skip").addEventListener("click", finishStoryScene);
  document.getElementById("btn-level-trans-skip").addEventListener("click", () => {
    sound.playClick();
    finishLevelTransition();
  });
  document.getElementById("btn-skip-finale").addEventListener("click", () => {
    sound.playClick();
    finishFinale();
  });

  document.getElementById("btn-start").addEventListener("click", () => {
    sound.playClick();
    transitionTo(() => {
      showOverlay(null);
      loadLevel(0, true);
    });
  });

  document.getElementById("btn-showcase").addEventListener("click", () => {
    sound.playClick();
    transitionTo(() => {
      startShowcaseMode();
    });
  });

  document.getElementById("btn-showcase-prev").addEventListener("click", () => {
    sound.playClick();
    loadShowcaseSlide((state.showcase.slideIndex - 1 + SHOWCASE_SLIDES.length) % SHOWCASE_SLIDES.length);
  });

  document.getElementById("btn-showcase-next").addEventListener("click", () => {
    sound.playClick();
    loadShowcaseSlide((state.showcase.slideIndex + 1) % SHOWCASE_SLIDES.length);
  });

  document.getElementById("btn-showcase-pause").addEventListener("click", toggleShowcasePause);
  document.getElementById("btn-showcase-exit").addEventListener("click", exitShowcaseMode);

  document.querySelectorAll(".showcase-env-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      sound.playClick();
      const envIdx = Number(pill.getAttribute("data-env-idx"));
      loadShowcaseSlide(state.showcase.slideIndex, envIdx);
    });
  });

  document.getElementById("btn-levels").addEventListener("click", () => {
    sound.playClick();
    buildLevelGrid();
    showOverlay("screen-levels");
  });

  document.getElementById("btn-levels-challenges").addEventListener("click", () => {
    sound.playClick();
    buildChallengesScreen();
    showOverlay("screen-challenges");
  });

  document.getElementById("btn-challenges-back").addEventListener("click", () => {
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

  const switchCreditsTab = (tabKey) => {
    document.querySelectorAll(".credits-tab").forEach((t) => {
      const active = t.getAttribute("data-credits-tab") === tabKey;
      t.classList.toggle("is-active", active);
      t.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".credits-panel").forEach((p) => {
      p.classList.toggle("is-active", p.id === `credits-panel-${tabKey}`);
    });
  };

  document.querySelectorAll(".credits-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      sound.playClick();
      switchCreditsTab(tab.getAttribute("data-credits-tab"));
    });
  });

  document.getElementById("btn-credits").addEventListener("click", () => {
    sound.playClick();
    switchCreditsTab("overview");
    showOverlay("screen-credits");
  });

  document.getElementById("btn-credits-play").addEventListener("click", () => {
    sound.playClick();
    transitionTo(() => {
      showOverlay(null);
      loadLevel(0, true);
    });
  });

  document.getElementById("btn-credits-levels").addEventListener("click", () => {
    sound.playClick();
    buildLevelGrid();
    showOverlay("screen-levels");
  });

  document.getElementById("btn-credits-jump").addEventListener("click", () => {
    sound.playClick();
    switchCreditsTab("credits");
  });

  document.getElementById("btn-credits-back").addEventListener("click", () => {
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
        state.challengeMedals = Array(5).fill(false);
        state.bestRecords = {};
        state.seenStories = [];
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
  // Smooth parallax easing (gentle drift during intro, dramatic focus on key events, disabled when Reduced Motion is active)
  if (state.reducedMotion) {
    state.parallax.x = 0;
    state.cameraFocus.zoom = 1;
    state.cameraFocus.targetZoom = 1;
  } else if (state.mode === "intro") {
    state.parallax.x = Math.sin(state.time * 0.45) * 14;
    state.cameraFocus.zoom = 1;
  } else if (state.cameraFocus.timer > 0) {
    state.cameraFocus.timer = Math.max(0, state.cameraFocus.timer - dt);
    state.parallax.x += (state.cameraFocus.offsetX - state.parallax.x) * Math.min(1, dt * 6);
    const tz = state.cameraFocus.targetZoom || 1;
    state.cameraFocus.zoom += (tz - state.cameraFocus.zoom) * Math.min(1, dt * 4.5);
  } else {
    state.parallax.x += (state.parallax.targetX - state.parallax.x) * Math.min(1, dt * 4);
    state.cameraFocus.zoom += (1 - state.cameraFocus.zoom) * Math.min(1, dt * 4);
  }

  if (state.mode === "intro") {
    updateOpeningCinematic(dt);
  } else if (state.mode === "level_transition" && state.levelTransition.active) {
    state.levelTransition.timer += dt;
    if (state.levelTransition.timer >= state.levelTransition.duration) {
      finishLevelTransition();
    }
  } else if (state.mode === GAME_STATES.PLAYING || (state.mode === "showcase" && !state.showcase.paused)) {
    updateSimulation(dt);
  }
  if (state.mode === "finale" && state.finale.active) {
    state.finale.timer += dt;
    if (Math.random() < 0.25 && state.level && state.level.obelisks && state.level.obelisks.length >= 3) {
      const obs = state.level.obelisks;
      spawnEnergyPulse(obs[0].x, obs[0].y - 90, obs[1].x, obs[1].y - 120);
      spawnEnergyPulse(obs[2].x, obs[2].y - 90, obs[1].x, obs[1].y - 120);
    }
    if (state.finale.timer >= state.finale.duration) {
      finishFinale();
    }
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
