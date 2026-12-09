"use strict";

/**
 * Safe roundRect polyfill for older Canvas2D implementations.
 */
if (typeof CanvasRenderingContext2D !== "undefined" && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, radii) {
    const r = Array.isArray(radii) ? radii[0] || 0 : radii || 0;
    this.beginPath();
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
    return this;
  };
}

/**
 * worldRenderer.js
 * Modular multi-layered fantasy-Egyptian megacity & water-engineering renderer.
 * Optimized with offscreen caching for static megacity geometry + 60fps animated layers.
 */

window.WorldRenderer = (function () {
  const W = 960;
  const H = 540;

  let cachedCanvas = null;
  let cachedThemeKey = null;

  /* ---------------------------------------------------------
     Layer 1: Magical Celestial Sky (Nebula, Aurora, Rings, Moons)
     --------------------------------------------------------- */
  function drawMagicalSky(ctx, theme, state) {
    const t = state.time;

    // 1. Deep Nebula Sky Gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.8);
    skyGrad.addColorStop(0, theme.skyStops[0]);
    skyGrad.addColorStop(0.26, theme.skyStops[1]);
    skyGrad.addColorStop(0.54, theme.skyStops[2]);
    skyGrad.addColorStop(0.8, theme.skyStops[3]);
    skyGrad.addColorStop(1, theme.skyStops[4]);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Subtle Nebula Glows
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    const neb1 = ctx.createRadialGradient(220, 110, 10, 220, 110, 240);
    neb1.addColorStop(0, theme.nebulaA);
    neb1.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, W, H * 0.7);

    const neb2 = ctx.createRadialGradient(760, 95, 10, 760, 95, 220);
    neb2.addColorStop(0, theme.nebulaB);
    neb2.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, W, H * 0.7);
    ctx.restore();

    // 3. Twinkling Starfield
    state.stars.forEach((s) => {
      const twinkle = 0.4 + 0.6 * Math.sin(t * s.twinkleSpeed + s.phase);
      ctx.fillStyle = `rgba(255, 250, 230, ${theme.starAlpha * twinkle})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // 4. Magical Aurora Ribbons
    if (theme.auroraColor) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (let band = 0; band < 2; band++) {
        ctx.beginPath();
        const baseY = 58 + band * 26;
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= W; x += 24) {
          const y =
            baseY +
            Math.sin(x * 0.012 + t * 0.65 + band * 1.4) * 16 +
            Math.cos(x * 0.025 - t * 0.4) * 8;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle = theme.auroraColor;
        ctx.lineWidth = 18 - band * 5;
        ctx.globalAlpha = 0.16 - band * 0.04;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Giant Celestial Rings (Slowly Rotating in Sky)
    drawCelestialRings(ctx, theme.sunX, theme.sunY, t, theme.accentGold);

    // 6. Glowing Crescent / Celestial Moon
    drawGlowingMoon(ctx, theme.moonX, theme.moonY, theme.moonColor);

    // 7. Massive Horizon Sun & Volumetric Light Rays
    const sx = theme.sunX;
    const sy = theme.sunY;
    const sunHalo = ctx.createRadialGradient(sx, sy, 16, sx, sy, 230);
    sunHalo.addColorStop(0, theme.sunCore);
    sunHalo.addColorStop(0.24, theme.sunGlow);
    sunHalo.addColorStop(1, "rgba(255, 160, 60, 0)");
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sx, sy, 230, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = theme.sunCore;
    ctx.beginPath();
    ctx.arc(sx, sy, 38, 0, Math.PI * 2);
    ctx.fill();

    // Volumetric Sunbeams
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (let i = 0; i < 4; i++) {
      const sway = Math.sin(t * 0.35 + i) * 16;
      const rayGrad = ctx.createLinearGradient(sx, sy, sx - 280 + i * 165 + sway, H);
      rayGrad.addColorStop(0, "rgba(255, 232, 165, 0.11)");
      rayGrad.addColorStop(1, "rgba(255, 200, 100, 0)");
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(sx - 16, sy);
      ctx.lineTo(sx + 16, sy);
      ctx.lineTo(sx - 200 + i * 165 + sway, H);
      ctx.lineTo(sx - 310 + i * 165 + sway, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 8. Pink & Purple Nebula Clouds with Golden Celestial Edges
    state.clouds.forEach((c) => {
      ctx.save();
      ctx.fillStyle = "rgba(138, 62, 134, 0.42)";
      ctx.strokeStyle = "rgba(255, 218, 138, 0.56)";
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

    // 9. Floating Crystal Formations & Occasional Shooting Star
    drawFloatingCrystals(ctx, t, theme);
    drawShootingStar(ctx, t);
  }

  function drawShootingStar(ctx, t) {
    const cycle = t % 9;
    if (cycle > 1.4) return;
    const prog = cycle / 1.4;
    const sx = 180 + prog * 340;
    const sy = 38 + prog * 95;
    ctx.save();
    const grad = ctx.createLinearGradient(sx, sy, sx - 55, sy - 16);
    grad.addColorStop(0, "rgba(255, 248, 210, 0.9)");
    grad.addColorStop(1, "rgba(255, 248, 210, 0)");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - 55, sy - 16);
    ctx.stroke();
    ctx.restore();
  }

  function drawCelestialRings(ctx, cx, cy, t, gold) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.22 + Math.sin(t * 0.1) * 0.03);
    ctx.strokeStyle = gold;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 185, 44, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = 0.15;
    ctx.setLineDash([8, 12]);
    ctx.lineDashOffset = -t * 12;
    ctx.beginPath();
    ctx.ellipse(0, 0, 225, 56, 0.08, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  function drawGlowingMoon(ctx, x, y, color) {
    ctx.save();
    const glow = ctx.createRadialGradient(x, y, 8, x, y, 76);
    glow.addColorStop(0, "rgba(255, 248, 224, 0.95)");
    glow.addColorStop(0.35, color);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 76, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fff9e6";
    ctx.beginPath();
    ctx.arc(x, y, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFloatingCrystals(ctx, t, theme) {
    const crystals = [
      { x: 118, y: 112, s: 12 },
      { x: 842, y: 94, s: 14 },
      { x: 615, y: 72, s: 9 },
    ];
    crystals.forEach((cr, idx) => {
      const bob = Math.sin(t * 1.6 + idx * 2) * 5;
      const cy = cr.y + bob;
      ctx.save();
      ctx.shadowColor = theme.runeColor;
      ctx.shadowBlur = 12;
      ctx.fillStyle = theme.runeColor;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.moveTo(cr.x, cy - cr.s);
      ctx.lineTo(cr.x + cr.s * 0.52, cy);
      ctx.lineTo(cr.x, cy + cr.s * 1.15);
      ctx.lineTo(cr.x - cr.s * 0.52, cy);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  }

  /* ---------------------------------------------------------
     Layer 2: Offscreen-Cached Megacity & Water Infrastructure
     --------------------------------------------------------- */
  function getMegacityCache(themeKey, theme) {
    if (cachedCanvas && cachedThemeKey === themeKey) {
      return cachedCanvas;
    }

    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const ctx = off.getContext("2d");

    // 1. Far Misty Mountain Peaks with Gradient Depth & Sunlit Ridges
    const mtnGrad = ctx.createLinearGradient(0, 195, 0, 340);
    mtnGrad.addColorStop(0, theme.mountainFar);
    mtnGrad.addColorStop(1, theme.mistColor || theme.mountainFar);
    ctx.fillStyle = mtnGrad;
    ctx.beginPath();
    ctx.moveTo(0, 325);
    const peaks = [
      [65, 228], [150, 270], [245, 205], [350, 260], [460, 218],
      [575, 270], [685, 208], [795, 258], [895, 214], [960, 262],
    ];
    peaks.forEach(([px, py]) => ctx.lineTo(px, py));
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // Sunlit Rim Highlight along Mountain Crests
    ctx.save();
    ctx.strokeStyle = theme.accentGold;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 325);
    peaks.forEach(([px, py]) => ctx.lineTo(px, py));
    ctx.stroke();
    ctx.restore();

    // 1b. Sculpted Sweeping Desert Dunes (Mid-Far Depth Layer)
    drawDesertDunes(ctx, theme);

    // 2. Level-Specific Distant Sky & Architectural Landmarks (escalating richness I -> V)
    if (themeKey === "courtyard") {
      // Level 1: Forgotten Oasis — Golden Desert Temple, Twin Pyramids, Arches & Oasis Colonnade
      drawDetailedPyramid(ctx, 200, 318, 195, 132, theme);
      drawDetailedPyramid(ctx, 735, 322, 165, 108, theme);
      drawMegacityPalaces(ctx, theme);
      drawOasisColonnade(ctx, theme);
      drawOasisArches(ctx, theme);
    } else if (themeKey === "twinObelisks") {
      // Level 2: Golden Aqueducts — Double-Tiered Arched Aqueducts & Suspended Bridge
      drawFloatingIsland(ctx, 145, 172, 92, 28, theme);
      drawDetailedPyramid(ctx, 225, 316, 155, 105, theme);
      drawCircularRotunda(ctx, 725, 318, 104, 86, theme);
      drawMegacityPalaces(ctx, theme);
      drawElevatedAqueduct(ctx, 0, 232, W, 24, theme);
      drawElevatedAqueduct(ctx, 0, 286, W, 32, theme);
      drawSuspendedBridge(ctx, 210, 212, 540, theme);
    } else if (themeKey === "aqueduct") {
      // Level 3: Guardian Citadel — Fortress Pylons, Blue Crystals & Enormous Colossi
      drawDetailedPyramid(ctx, 185, 316, 160, 106, theme);
      drawCitadelPylon(ctx, 118, 322, 54, 126, theme);
      drawCitadelPylon(ctx, 842, 322, 54, 126, theme);
      drawCitadelCrystals(ctx, theme);
      drawMegacityPalaces(ctx, theme);
      drawElevatedAqueduct(ctx, 0, 286, W, 32, theme);
      drawGuardianStatue(ctx, 305, 376, 1, theme);
      drawGuardianStatue(ctx, 655, 376, -1, theme);
    } else if (themeKey === "sanctum") {
      // Level 4: Shattered Labyrinth — Floating Ruins, Broken Aqueduct, Sky-Bridge & Caverns
      drawFloatingIsland(ctx, 155, 182, 86, 30, theme);
      drawFloatingIsland(ctx, 815, 174, 94, 34, theme);
      drawMegacityPalaces(ctx, theme);
      drawBrokenBridge(ctx, 210, 238, 540, theme);
      drawBrokenAqueduct(ctx, 40, 286, W - 80, theme);
      drawUndergroundVaults(ctx, theme);
    } else {
      // Level 5: Eternal Obelisk — Grand Celestial Temple, Giant Luminous Obelisk & 3 Floating Sanctums
      drawGiantLuminousObelisk(ctx, 480, 318, theme);
      drawFloatingIsland(ctx, 138, 174, 96, 32, theme);
      drawFloatingIsland(ctx, 480, 128, 78, 24, theme);
      drawFloatingIsland(ctx, 818, 160, 106, 36, theme);
      drawDetailedPyramid(ctx, 210, 316, 175, 118, theme);
      drawCircularRotunda(ctx, 685, 318, 96, 82, theme);
      drawCitadelPylon(ctx, 96, 322, 48, 115, theme);
      drawCitadelPylon(ctx, 864, 322, 48, 115, theme);
      drawMegacityPalaces(ctx, theme);
      drawElevatedAqueduct(ctx, 0, 286, W, 32, theme);
      drawSuspendedBridge(ctx, 240, 226, 480, theme);
    }

    // 7. Atmospheric Mist Layer
    const mist = ctx.createLinearGradient(0, 250, 0, 365);
    mist.addColorStop(0, "rgba(255,255,255,0)");
    mist.addColorStop(1, theme.mistColor);
    ctx.fillStyle = mist;
    ctx.fillRect(0, 250, W, 115);

    // 8. Midground Oasis Terraces & Emerald Gardens
    ctx.fillStyle = theme.mountainNear;
    ctx.beginPath();
    ctx.moveTo(0, 362);
    ctx.quadraticCurveTo(220, 325, 480, 358);
    ctx.quadraticCurveTo(730, 385, W, 342);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    const gardenGrad = ctx.createLinearGradient(0, 348, 0, 440);
    gardenGrad.addColorStop(0, theme.foliageLight);
    gardenGrad.addColorStop(1, theme.foliageDark);
    ctx.fillStyle = gardenGrad;
    ctx.beginPath();
    ctx.moveTo(0, 384);
    ctx.quadraticCurveTo(175, 354, 355, 384);
    ctx.quadraticCurveTo(550, 348, 745, 382);
    ctx.quadraticCurveTo(860, 358, W, 378);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    // 9. Colossal Guardian Statues & Monumental Gateways
    drawGuardianStatue(ctx, 84, 380, 1, theme);
    drawGuardianStatue(ctx, 876, 378, -1, theme);

    cachedCanvas = off;
    cachedThemeKey = themeKey;
    return off;
  }

  function drawOasisArches(ctx, theme) {
    ctx.save();
    [165, 795].forEach((ax) => {
      ctx.fillStyle = theme.palaceDark;
      ctx.fillRect(ax - 24, 282, 8, 52);
      ctx.fillRect(ax + 16, 282, 8, 52);
      ctx.beginPath();
      ctx.arc(ax, 284, 24, Math.PI, 0);
      ctx.lineWidth = 7;
      ctx.strokeStyle = theme.palaceMid;
      ctx.stroke();
      ctx.fillStyle = theme.accentGold;
      ctx.fillRect(ax - 3, 257, 6, 6);
    });
    ctx.restore();
  }

  function drawOasisColonnade(ctx, theme) {
    ctx.save();
    [130, 270, 690, 830].forEach((px) => {
      ctx.fillStyle = theme.palaceMid;
      ctx.fillRect(px - 6, 268, 12, 62);
      ctx.fillStyle = theme.accentGold;
      ctx.fillRect(px - 9, 265, 18, 4);
      ctx.fillStyle = theme.runeColor;
      ctx.globalAlpha = 0.75;
      ctx.font = "10px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("☥", px, 294);
      ctx.globalAlpha = 1;
    });
    ctx.restore();
  }

  function drawCitadelCrystals(ctx, theme) {
    ctx.save();
    [118, 240, 720, 842].forEach((cx, idx) => {
      const cy = idx === 0 || idx === 3 ? 184 : 272;
      ctx.fillStyle = "#5cf2ff";
      ctx.shadowColor = "#5cf2ff";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 16);
      ctx.lineTo(cx + 7, cy);
      ctx.lineTo(cx, cy + 10);
      ctx.lineTo(cx - 7, cy);
      ctx.closePath();
      ctx.fill();
    });
    ctx.restore();
  }

  function drawBrokenAqueduct(ctx, x, y, w, theme) {
    ctx.save();
    const gap1 = x + w * 0.34;
    const gap2 = x + w * 0.56;
    drawElevatedAqueduct(ctx, x, y, gap1 - x, 26, theme);
    drawElevatedAqueduct(ctx, gap2, y, x + w - gap2, 26, theme);
    ctx.restore();
  }

  function drawDesertDunes(ctx, theme) {
    ctx.save();
    const duneGrad = ctx.createLinearGradient(0, 265, 0, 355);
    duneGrad.addColorStop(0, theme.pyramidLight);
    duneGrad.addColorStop(1, theme.mountainNear);
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = duneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 332);
    ctx.quadraticCurveTo(160, 286, 340, 318);
    ctx.quadraticCurveTo(540, 282, 740, 320);
    ctx.quadraticCurveTo(860, 294, W, 316);
    ctx.lineTo(W, 380);
    ctx.lineTo(0, 380);
    ctx.closePath();
    ctx.fill();

    // Sunlit dune crest line
    ctx.strokeStyle = theme.accentGold;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 332);
    ctx.quadraticCurveTo(160, 286, 340, 318);
    ctx.quadraticCurveTo(540, 282, 740, 320);
    ctx.quadraticCurveTo(860, 294, W, 316);
    ctx.stroke();
    ctx.restore();
  }

  function drawCitadelPylon(ctx, cx, baseY, w, h, theme) {
    ctx.save();
    const topW = w * 0.72;
    ctx.fillStyle = theme.palaceDark;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, baseY);
    ctx.lineTo(cx - topW / 2, baseY - h);
    ctx.lineTo(cx + topW / 2, baseY - h);
    ctx.lineTo(cx + w / 2, baseY);
    ctx.closePath();
    ctx.fill();

    // Sunlit side face
    ctx.fillStyle = theme.palaceMid;
    ctx.beginPath();
    ctx.moveTo(cx, baseY);
    ctx.lineTo(cx, baseY - h);
    ctx.lineTo(cx + topW / 2, baseY - h);
    ctx.lineTo(cx + w / 2, baseY);
    ctx.closePath();
    ctx.fill();

    // Golden cornice cap & glowing rune slit
    ctx.fillStyle = theme.accentGold;
    ctx.fillRect(cx - topW / 2 - 4, baseY - h - 5, topW + 8, 6);
    ctx.fillStyle = theme.runeColor;
    ctx.globalAlpha = 0.75;
    ctx.fillRect(cx - 2, baseY - h + 18, 4, h * 0.45);
    ctx.restore();
  }

  function drawFloatingIsland(ctx, cx, cy, w, h, theme) {
    // Underside Jagged Rock Spire
    ctx.fillStyle = theme.palaceDark;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.5, cy);
    ctx.lineTo(cx + w * 0.5, cy);
    ctx.lineTo(cx + w * 0.25, cy + h * 1.1);
    ctx.lineTo(cx, cy + h * 1.8);
    ctx.lineTo(cx - w * 0.28, cy + h * 0.95);
    ctx.closePath();
    ctx.fill();

    // Lush Top Grass Cap
    ctx.fillStyle = theme.foliageLight;
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.52, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Miniature Floating Temple
    ctx.fillStyle = theme.palaceLight;
    ctx.fillRect(cx - 22, cy - 26, 44, 24);
    ctx.fillStyle = theme.accentGold;
    ctx.beginPath();
    ctx.arc(cx, cy - 26, 16, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(cx - 1.5, cy - 50, 3, 10);
  }

  function drawDetailedPyramid(ctx, cx, baseY, width, height, theme) {
    const apexY = baseY - height;
    const ridgeX = cx + width * 0.1;

    ctx.fillStyle = theme.pyramidLight;
    ctx.beginPath();
    ctx.moveTo(cx, apexY);
    ctx.lineTo(cx + width / 2, baseY);
    ctx.lineTo(ridgeX, baseY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = theme.pyramidDark;
    ctx.beginPath();
    ctx.moveTo(cx, apexY);
    ctx.lineTo(ridgeX, baseY);
    ctx.lineTo(cx - width / 2, baseY);
    ctx.closePath();
    ctx.fill();

    // Subtle sandstone masonry courses
    ctx.save();
    ctx.strokeStyle = "rgba(40, 20, 10, 0.16)";
    ctx.lineWidth = 1;
    for (let row = 1; row <= 5; row++) {
      const frac = row / 6;
      const yy = apexY + height * frac;
      const lx = cx - (width * 0.5) * frac;
      const rx = cx + (width * 0.5) * frac;
      ctx.beginPath();
      ctx.moveTo(lx, yy);
      ctx.lineTo(rx, yy);
      ctx.stroke();
    }
    ctx.restore();

    // Golden Capstone
    const capH = height * 0.16;
    ctx.fillStyle = theme.accentGold;
    ctx.beginPath();
    ctx.moveTo(cx, apexY);
    ctx.lineTo(cx + width * 0.08, apexY + capH);
    ctx.lineTo(cx - width * 0.06, apexY + capH);
    ctx.closePath();
    ctx.fill();
  }

  function drawCircularRotunda(ctx, cx, baseY, w, h, theme) {
    ctx.fillStyle = theme.palaceDark;
    ctx.fillRect(cx - w / 2, baseY - h * 0.65, w, h * 0.65);

    // Colonnade Pillars
    for (let x = cx - w / 2 + 6; x < cx + w / 2 - 6; x += 14) {
      ctx.fillStyle = theme.palaceLight;
      ctx.fillRect(x, baseY - h * 0.6, 6, h * 0.55);
    }

    // Tiered Golden Dome
    ctx.fillStyle = theme.accentGold;
    ctx.beginPath();
    ctx.arc(cx, baseY - h * 0.65, w * 0.44, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "#fff1be";
    ctx.fillRect(cx - 2, baseY - h * 1.18, 4, 16);
  }

  function drawMegacityPalaces(ctx, theme) {
    // Central Grand Palace Towers
    drawPalaceTower(ctx, 378, 178, 36, 165, theme);
    drawPalaceTower(ctx, 546, 172, 38, 170, theme);

    // Central Hall
    ctx.fillStyle = theme.palaceMid;
    ctx.fillRect(410, 224, 140, 120);
    ctx.fillStyle = theme.palaceLight;
    ctx.fillRect(414, 224, 66, 120);

    // Main Golden Dome
    ctx.fillStyle = theme.accentGold;
    ctx.beginPath();
    ctx.arc(480, 224, 42, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(478, 166, 4, 18);

    // Balconies & Glowing Arched Windows
    for (let wx = 426; wx <= 526; wx += 22) {
      ctx.fillStyle = theme.palaceDark;
      ctx.beginPath();
      ctx.roundRect(wx, 248, 12, 24, [6, 6, 0, 0]);
      ctx.fill();
      ctx.fillStyle = theme.windowGlow;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.roundRect(wx + 2, 250, 8, 20, [4, 4, 0, 0]);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Grand Staircase
    for (let s = 0; s < 7; s++) {
      ctx.fillStyle = s % 2 === 0 ? theme.palaceLight : theme.palaceMid;
      ctx.fillRect(442 - s * 5, 312 + s * 6, 76 + s * 10, 6);
    }
  }

  function drawPalaceTower(ctx, x, y, w, h, theme) {
    ctx.fillStyle = theme.palaceDark;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = theme.palaceLight;
    ctx.fillRect(x, y, w * 0.45, h);

    ctx.fillStyle = theme.accentGold;
    ctx.fillRect(x - 4, y - 6, w + 8, 7);
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y - 28);
    ctx.lineTo(x + w - 2, y - 6);
    ctx.lineTo(x + 2, y - 6);
    ctx.closePath();
    ctx.fill();

    for (let wy = y + 18; wy < y + h - 32; wy += 26) {
      ctx.fillStyle = theme.windowGlow;
      ctx.beginPath();
      ctx.roundRect(x + w / 2 - 4, wy, 8, 14, [4, 4, 0, 0]);
      ctx.fill();
    }
  }

  function drawElevatedAqueduct(ctx, x, y, w, h, theme) {
    ctx.save();
    ctx.fillStyle = theme.palaceMid;
    ctx.fillRect(x, y, w, 10);
    ctx.fillStyle = theme.accentGold;
    ctx.fillRect(x, y, w, 2.5);

    // Sculpted Stone Arches & Golden Keystones
    const span = 48;
    for (let ax = 0; ax < w; ax += span) {
      ctx.fillStyle = theme.palaceDark;
      ctx.fillRect(ax + 2, y + 10, 12, h);
      ctx.beginPath();
      ctx.moveTo(ax + 14, y + 10);
      ctx.lineTo(ax + span + 2, y + 10);
      ctx.lineTo(ax + span + 2, y + 26);
      ctx.arc(ax + 14 + (span - 12) / 2, y + 26, (span - 12) / 2, 0, Math.PI, true);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = theme.accentGold;
      ctx.fillRect(ax + span / 2 + 4, y + 9, 4, 4);
    }
    ctx.restore();
  }

  function drawSuspendedBridge(ctx, x1, y, w, theme) {
    const x2 = x1 + w;
    ctx.strokeStyle = theme.accentGold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.quadraticCurveTo(x1 + w / 2, y + 26, x2, y);
    ctx.stroke();

    ctx.fillStyle = theme.palaceMid;
    ctx.fillRect(x1, y + 12, w, 5);
  }

  function drawBrokenBridge(ctx, x1, y, w, theme) {
    const gapStart = x1 + w * 0.42;
    const gapEnd = x1 + w * 0.58;
    ctx.fillStyle = theme.palaceMid;
    ctx.fillRect(x1, y, gapStart - x1, 10);
    ctx.fillRect(gapEnd, y, x1 + w - gapEnd, 10);
    ctx.fillStyle = theme.accentGold;
    ctx.fillRect(x1, y, gapStart - x1, 2.5);
    ctx.fillRect(gapEnd, y, x1 + w - gapEnd, 2.5);
  }

  function drawGiantLuminousObelisk(ctx, cx, baseY, theme) {
    const h = 235;
    const w = 44;
    const glow = ctx.createRadialGradient(cx, baseY - h * 0.55, 12, cx, baseY - h * 0.55, 145);
    glow.addColorStop(0, "rgba(115, 248, 255, 0.42)");
    glow.addColorStop(0.5, "rgba(255, 220, 120, 0.2)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, baseY - h * 0.55, 145, 0, Math.PI * 2);
    ctx.fill();

    // Stepped Monumental Pedestal
    ctx.fillStyle = theme.palaceDark;
    ctx.fillRect(cx - w * 0.85, baseY - 14, w * 1.7, 14);
    ctx.fillStyle = theme.accentGold;
    ctx.fillRect(cx - w * 0.88, baseY - 16, w * 1.76, 3);

    // Sunlit & Shadowed Obelisk Faces
    ctx.fillStyle = theme.palaceLight;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, baseY - 14);
    ctx.lineTo(cx - w * 0.3, baseY - h + 28);
    ctx.lineTo(cx, baseY - h);
    ctx.lineTo(cx + w * 0.3, baseY - h + 28);
    ctx.lineTo(cx + w / 2, baseY - 14);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = theme.palaceMid;
    ctx.beginPath();
    ctx.moveTo(cx, baseY - 14);
    ctx.lineTo(cx, baseY - h);
    ctx.lineTo(cx + w * 0.3, baseY - h + 28);
    ctx.lineTo(cx + w / 2, baseY - 14);
    ctx.closePath();
    ctx.fill();

    // Golden Pyramidion Capstone
    ctx.fillStyle = theme.accentGold;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.3, baseY - h + 28);
    ctx.lineTo(cx, baseY - h);
    ctx.lineTo(cx + w * 0.3, baseY - h + 28);
    ctx.closePath();
    ctx.fill();

    // Glowing Etched Celestial Runes up the Shaft
    ctx.save();
    ctx.fillStyle = theme.runeColor;
    ctx.shadowColor = theme.runeColor;
    ctx.shadowBlur = 8;
    ctx.font = "bold 11px Georgia, serif";
    ctx.textAlign = "center";
    ["✦", "☥", "◈", "☀", "☥"].forEach((glyph, idx) => {
      ctx.fillText(glyph, cx, baseY - h + 56 + idx * 30);
    });
    ctx.restore();
  }

  function drawUndergroundVaults(ctx, theme) {
    ctx.fillStyle = theme.palaceDark;
    for (let vx = 40; vx < W - 40; vx += 110) {
      ctx.beginPath();
      ctx.arc(vx + 45, 368, 36, Math.PI, 0);
      ctx.fill();
      // Glowing crystal stalactites inside vaults
      ctx.fillStyle = theme.runeColor;
      ctx.beginPath();
      ctx.moveTo(vx + 41, 336);
      ctx.lineTo(vx + 49, 336);
      ctx.lineTo(vx + 45, 352);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = theme.palaceDark;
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

    // Torso & Golden Collar
    ctx.fillStyle = theme.palaceMid;
    ctx.fillRect(-12, -54, 22, 40);
    ctx.fillStyle = theme.accentGold;
    ctx.fillRect(-12, -54, 22, 5);

    // Nemes Headdress Wings & Head
    ctx.fillStyle = theme.palaceDark;
    ctx.beginPath();
    ctx.moveTo(-14, -52);
    ctx.lineTo(-10, -72);
    ctx.lineTo(10, -72);
    ctx.lineTo(13, -52);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = theme.palaceLight;
    ctx.beginPath();
    ctx.arc(0, -62, 10, 0, Math.PI * 2);
    ctx.fill();

    // Uraeus Crown Crest
    ctx.fillStyle = theme.accentGold;
    ctx.beginPath();
    ctx.moveTo(-6, -70);
    ctx.lineTo(0, -88);
    ctx.lineTo(6, -70);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  /* ---------------------------------------------------------
     Layer 3: Animated Machinery, Waterfalls & Oasis Rivers
     --------------------------------------------------------- */
  function drawAnimatedInfrastructure(ctx, theme, state, themeKey) {
    const t = state.time;

    // Animated Golden Inscriptions on Distant Temple Obelisks
    const distObs = [362, 598];
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = "bold 10px Georgia, serif";
    distObs.forEach((ox, idx) => {
      const pulse = 0.4 + 0.6 * Math.sin(t * 2.2 + idx * 1.5);
      ctx.fillStyle = `rgba(255, 224, 125, ${pulse})`;
      ctx.fillText("☥", ox, 215);
      ctx.fillText("◈", ox, 232);
      ctx.fillText("☀", ox, 249);
    });
    ctx.restore();

    // Magical Storm Wisps for Shattered Labyrinth (Level 4)
    if (themeKey === "sanctum") {
      ctx.save();
      const flash = Math.sin(t * 4.7) > 0.88 ? 0.55 : 0.14;
      ctx.strokeStyle = `rgba(186, 130, 255, ${flash})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(155, 190);
      ctx.lineTo(175, 225);
      ctx.lineTo(160, 245);
      ctx.lineTo(185, 275);
      ctx.stroke();
      ctx.restore();
    }

    // 1. Giant Rotating Astronomical Astrolabe & Golden Gears
    drawAstronomicalMachine(ctx, 295, 195, 42, t, theme);
    drawGoldenGear(ctx, 642, 232, 26, 10, -t * 0.45, theme);
    drawGoldenGear(ctx, 682, 256, 18, 8, t * 0.65, theme);

    // 2. Massive Rotating Bronze Water Wheels
    drawWaterWheel(ctx, 220, 376, 30, t * 1.4, theme);
    drawWaterWheel(ctx, 745, 374, 28, -t * 1.3, theme);

    // 3. Elevated Aqueduct Flowing Turquoise Stream
    ctx.fillStyle = theme.oasisTop;
    ctx.fillRect(0, 282, W, 5);
    ctx.strokeStyle = "rgba(215, 255, 255, 0.7)";
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 18]);
    ctx.lineDashOffset = -t * 70;
    ctx.beginPath();
    ctx.moveTo(0, 284);
    ctx.lineTo(W, 284);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4. Giant Waterfalls from Floating Islands & Aqueduct (escalate by level & react to water network)
    const activity = state.worldActivity || 0;
    const allFalls = [
      { x: 132, y: 184, w: 10 + activity * 4, h: 204 },
      { x: 422, y: 286, w: 12 + activity * 4, h: 102 },
      { x: 576, y: 286, w: 12 + activity * 4, h: 102 },
      { x: 814, y: 168, w: 10 + activity * 4, h: 216 },
    ];
    const falls = themeKey === "courtyard"
      ? allFalls.slice(1, 3)
      : (themeKey === "twinObelisks" || themeKey === "aqueduct" ? allFalls.slice(0, 3) : allFalls);

    if (themeKey === "celestialOasis" && activity > 0.15) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const beamGrad = ctx.createLinearGradient(480, 30, 480, 318);
      beamGrad.addColorStop(0, "rgba(110, 250, 255, 0)");
      beamGrad.addColorStop(0.5, `rgba(110, 250, 255, ${0.12 + activity * 0.2})`);
      beamGrad.addColorStop(1, `rgba(255, 224, 130, ${0.18 + activity * 0.25})`);
      ctx.fillStyle = beamGrad;
      ctx.fillRect(466, 20, 28, 298);

      // Blue, gold & purple celestial energy halo around Eternal Obelisk apex
      ctx.strokeStyle = `rgba(186, 130, 255, ${0.22 + activity * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(480, 96, 44 + Math.sin(t * 2) * 5, 13, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    falls.forEach((f) => {
      const fGrad = ctx.createLinearGradient(f.x, f.y, f.x, f.y + f.h);
      fGrad.addColorStop(0, "#9efaff");
      fGrad.addColorStop(1, theme.oasisTop);
      ctx.fillStyle = fGrad;
      ctx.fillRect(f.x, f.y, f.w, f.h);

      ctx.strokeStyle = `rgba(255, 255, 255, ${0.65 + activity * 0.28})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 10]);
      ctx.lineDashOffset = -t * (80 + activity * 85);
      ctx.beginPath();
      ctx.moveTo(f.x + f.w * 0.5, f.y);
      ctx.lineTo(f.x + f.w * 0.5, f.y + f.h);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = `rgba(180, 252, 255, ${0.42 + activity * 0.3})`;
      ctx.beginPath();
      ctx.ellipse(f.x + f.w * 0.5, f.y + f.h, 18 + activity * 8 + Math.sin(t * 4) * 3, 5 + activity * 2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Atmospheric waterfall mist & floating glowing droplets
      const mistR = 26 + activity * 14;
      const wMist = ctx.createRadialGradient(f.x + f.w * 0.5, f.y + f.h - 4, 2, f.x + f.w * 0.5, f.y + f.h - 4, mistR);
      wMist.addColorStop(0, `rgba(175, 252, 255, ${0.22 + activity * 0.18})`);
      wMist.addColorStop(1, "rgba(175, 252, 255, 0)");
      ctx.fillStyle = wMist;
      ctx.beginPath();
      ctx.arc(f.x + f.w * 0.5, f.y + f.h - 4, mistR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(215, 254, 255, 0.72)";
      for (let d = 0; d < 2; d++) {
        const dx = f.x + f.w * 0.5 + Math.sin(t * 3 + d * 2.1 + f.x) * 11;
        const dy = f.y + f.h - 4 - ((t * 18 + d * 12) % 24);
        ctx.beginPath();
        ctx.arc(dx, dy, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Animated Statue Eyes & Floating Magical Lanterns
    const eyePulse = 0.45 + 0.55 * Math.sin(t * 3 + activity * 4);
    ctx.fillStyle = `rgba(120, 250, 255, ${eyePulse})`;
    ctx.beginPath();
    ctx.arc(87, 318, 2.2, 0, Math.PI * 2);
    ctx.arc(873, 316, 2.2, 0, Math.PI * 2);
    ctx.fill();

    [265, 695].forEach((lx, idx) => {
      const ly = 338 + Math.sin(t * 1.9 + idx * 2) * 5;
      ctx.fillStyle = "rgba(255, 224, 130, 0.25)";
      ctx.beginPath();
      ctx.arc(lx, ly, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe89e";
      ctx.fillRect(lx - 3, ly - 5, 6, 10);
    });

    // 5. Reflective Turquoise Oasis River
    const riverGrad = ctx.createLinearGradient(0, 382, 0, 460);
    riverGrad.addColorStop(0, theme.oasisTop);
    riverGrad.addColorStop(1, theme.oasisDeep);
    ctx.fillStyle = riverGrad;
    ctx.beginPath();
    ctx.moveTo(0, 405);
    ctx.quadraticCurveTo(240, 386, 480, 395);
    ctx.quadraticCurveTo(720, 405, W, 388);
    ctx.lineTo(W, 462);
    ctx.lineTo(0, 462);
    ctx.closePath();
    ctx.fill();

    // Water Reflections
    for (let i = 0; i < 16; i++) {
      const rx = ((i * 74 + t * 20) % (W + 40)) - 20;
      const ry = 400 + (i % 4) * 9;
      ctx.strokeStyle = i % 3 === 0 ? "rgba(255, 232, 165, 0.45)" : "rgba(185, 252, 255, 0.45)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + 28 + Math.sin(t * 3 + i) * 8, ry);
      ctx.stroke();
    }
  }

  function drawAstronomicalMachine(ctx, cx, cy, r, t, theme) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = theme.accentGold;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 2;

    ctx.save();
    ctx.rotate(t * 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6));
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(-t * 0.55);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.72, r * 0.32, 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = theme.runeColor;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWaterWheel(ctx, cx, cy, r, angle, theme) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    ctx.strokeStyle = theme.accentGold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = theme.palaceLight;
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4));
      ctx.stroke();
    }

    ctx.fillStyle = theme.accentGold;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawGoldenGear(ctx, cx, cy, r, teeth, angle, theme) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = theme.accentGold;
    ctx.fillStyle = "rgba(180, 120, 35, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = theme.accentGold;
      ctx.fillRect(-3, -r, 6, r * 0.25);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------------------------------------------------------
     Layer 4: Living Nature (Palms, Lotus, Birds, Butterflies)
     --------------------------------------------------------- */
  function drawLivingNature(ctx, theme, state) {
    const t = state.time;
    drawPalmTree(ctx, 48, 392, 92, -0.14, t, theme);
    drawPalmTree(ctx, 162, 388, 76, 0.12, t, theme);
    drawPalmTree(ctx, 792, 386, 84, -0.1, t, theme);
    drawPalmTree(ctx, 912, 390, 96, 0.15, t, theme);

    // Exotic Lotus Flowers
    [132, 205, 315, 645, 735, 835].forEach((fx, idx) => {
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

    // Distant Birds
    ctx.strokeStyle = "rgba(42, 20, 28, 0.72)";
    ctx.lineWidth = 1.6;
    state.birds.forEach((b) => {
      const wing = Math.sin(t * 7 + b.flapOffset) * 5 * b.scale;
      ctx.beginPath();
      ctx.moveTo(b.x - 7 * b.scale, b.y + wing);
      ctx.quadraticCurveTo(b.x - 3 * b.scale, b.y - 3 * b.scale, b.x, b.y);
      ctx.quadraticCurveTo(b.x + 3 * b.scale, b.y - 3 * b.scale, b.x + 7 * b.scale, b.y + wing);
      ctx.stroke();
    });

    // Fluttering Butterflies
    state.butterflies.forEach((bf) => {
      const flutter = Math.abs(Math.sin(t * 12 + bf.phase));
      ctx.fillStyle = bf.color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.ellipse(bf.x - 2, bf.y, 3 * flutter + 1, 2.2, -0.4, 0, Math.PI * 2);
      ctx.ellipse(bf.x + 2, bf.y, 3 * flutter + 1, 2.2, 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });
  }

  function drawPalmTree(ctx, baseX, baseY, height, lean, t, theme) {
    const sway = Math.sin(t * 1.4 + baseX * 0.03) * 5;
    const topX = baseX + lean * height + sway;
    const topY = baseY - height;

    ctx.strokeStyle = "#5c361d";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(baseX + lean * height * 0.4, baseY - height * 0.55, topX, topY);
    ctx.stroke();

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

  function renderSky(ctx, theme, state) {
    const px = state.parallax ? state.parallax.x * 0.08 : 0;
    ctx.save();
    ctx.translate(px, 0);
    drawMagicalSky(ctx, theme, state);
    ctx.restore();
  }

  function renderDistantArchitecture(ctx, themeKey, theme, state) {
    const px = state.parallax ? state.parallax.x * 0.22 : 0;
    const cache = getMegacityCache(themeKey, theme);
    ctx.save();
    ctx.translate(px, 0);
    ctx.drawImage(cache, 0, 0);
    ctx.restore();
  }

  function renderMidground(ctx, theme, state, themeKey) {
    const px = state.parallax ? state.parallax.x * 0.42 : 0;
    ctx.save();
    ctx.translate(px, 0);
    drawAnimatedInfrastructure(ctx, theme, state, themeKey);
    drawLivingNature(ctx, theme, state);
    ctx.restore();
  }

  function renderBackground(ctx, themeKey, theme, state) {
    renderSky(ctx, theme, state);
    renderDistantArchitecture(ctx, themeKey, theme, state);
  }

  return {
    renderSky,
    renderDistantArchitecture,
    renderBackground,
    renderMidground,
  };
})();
