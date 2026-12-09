"use strict";

/**
 * puzzleEngine.js
 * Phase 3 – Reusable Interactive Mechanisms, Environmental Challenges,
 * Water-Routing Rules, Hint & Feedback Foundation.
 */

window.PuzzleEngine = (function () {
  /**
   * Updates all Phase 3 mechanisms on a level:
   * - Timed gates countdown
   * - Moving platforms oscillation
   * - Rotating bridges interpolation
   * - Pressure plates checking linked basin water level
   * - Sand blockages clearing when clicked or eroded by high pressure
   * - Wind zones pulsing
   */
  function updateMechanisms(lvl, dt, time, onFeedback) {
    if (!lvl) return;

    // 1. Timed / Conditional Water Gates + Smooth Gate Animation
    if (lvl.gates) {
      lvl.gates.forEach((g) => {
        if (g.requiresPressure || g.requiresSwitch) {
          let pressureOk = true;
          let switchOk = true;
          if (g.requiresPressure) {
            const b = lvl.basins.find((x) => x.id === g.requiresPressure.basinId);
            pressureOk = b ? b.level / b.capacity >= g.requiresPressure.threshold : false;
          }
          if (g.requiresSwitch && lvl.switches) {
            const sw = lvl.switches.find((x) => x.id === g.requiresSwitch);
            switchOk = sw ? sw.active : false;
          }
          const wasOpen = g.open;
          g.open = pressureOk && switchOk;
          if (g.open && !wasOpen && onFeedback) {
            onFeedback(`Conditional Gate "${g.label}" unlocked!`);
          }
        }
        if (g.timed && g.open && g.timer > 0) {
          g.timer = Math.max(0, g.timer - dt);
          if (g.timer === 0) {
            g.open = false;
            if (onFeedback) onFeedback(`Timed Gate "${g.label}" sealed shut!`);
          }
        }
        const targetOpen = g.open ? 1 : 0;
        if (g.animOpen === undefined) g.animOpen = targetOpen;
        g.animOpen += (targetOpen - g.animOpen) * Math.min(1, dt * 10);
      });
    }

    // 2. Moving Stone Platforms (can carry or block water paths)
    if (lvl.movingPlatforms) {
      lvl.movingPlatforms.forEach((mp) => {
        const prevT = mp.t || 0;
        mp.t = (Math.sin(time * mp.speed + (mp.phase || 0)) + 1) * 0.5;
        mp.x = mp.x1 + (mp.x2 - mp.x1) * mp.t;
        mp.y = mp.y1 + (mp.y2 - mp.y1) * mp.t;
        mp.aligned = Math.abs(mp.t - (mp.targetT ?? 0.5)) <= (mp.tolerance ?? 0.28);
        if (mp.wasAligned !== undefined && mp.wasAligned !== mp.aligned && mp.notify) {
          // silent state change
        }
        mp.wasAligned = mp.aligned;
      });
    }

    // 3. Rotating Bridges (smooth angle interpolation)
    if (lvl.rotatingBridges) {
      lvl.rotatingBridges.forEach((rb) => {
        const target = rb.connected ? 0 : -0.65;
        rb.angle += (target - rb.angle) * Math.min(1, dt * 6);
      });
    }

    // 4. Pressure Plates (triggered by cistern water level >= threshold)
    if (lvl.pressurePlates) {
      lvl.pressurePlates.forEach((pp) => {
        const basin = lvl.basins.find((b) => b.id === pp.basinId);
        const ratio = basin ? basin.level / basin.capacity : 0;
        const wasActive = pp.active;
        pp.active = ratio >= pp.threshold;

        if (pp.active !== wasActive) {
          applyTargetLink(lvl, pp.targetId, pp.active);
          if (pp.active && onFeedback) {
            onFeedback(`Pressure Plate "${pp.label}" activated!`);
          }
        }
        const targetPress = pp.active ? 1 : 0;
        if (pp.pressAnim === undefined) pp.pressAnim = targetPress;
        pp.pressAnim += (targetPress - pp.pressAnim) * Math.min(1, dt * 12);
      });
    }

    // 5. Wind Zones (oscillating gusts affecting exposed channels)
    if (lvl.windZones) {
      lvl.windZones.forEach((wz) => {
        wz.strength = 0.5 + 0.5 * Math.sin(time * (wz.freq || 1.4));
      });
    }

    // 5b. Sand Blockage clearing dissolve animation
    if (lvl.sandBlockages) {
      lvl.sandBlockages.forEach((sb) => {
        if (sb.cleared) {
          sb.clearAnim = Math.min(1, (sb.clearAnim || 0) + dt * 3.2);
        } else {
          sb.clearAnim = 0;
        }
      });
    }

    // 6. Water Leakage on damaged basins
    lvl.basins.forEach((b) => {
      if (b.leakRate && b.level > 0) {
        b.level = Math.max(0, b.level - b.leakRate * dt);
      }
    });

    // 7. Guardian Sentry Patrols (disrupt active pumps in scan range)
    if (lvl.sentries) {
      lvl.sentries.forEach((s) => {
        if (s.dir === undefined) s.dir = 1;
        s.x += s.speed * s.dir * dt;
        if (s.x >= s.x2) {
          s.x = s.x2;
          s.dir = -1;
        } else if (s.x <= s.x1) {
          s.x = s.x1;
          s.dir = 1;
        }

        if (lvl.pumps) {
          lvl.pumps.forEach((p) => {
            if (!p.active) return;
            const pmx = (p.x1 + p.x2) / 2;
            const pmy = (p.y1 + p.y2) / 2;
            if (Math.abs(s.x - pmx) <= (s.radius || 38) && Math.abs(s.y - pmy) <= 55) {
              p.active = false;
              if (onFeedback) {
                onFeedback(`Guardian Sentry halted Screw ${p.key}! Wait for it to pass.`);
              }
            }
          });
        }
      });
    }
  }

  /**
   * Applies a boolean activation state to a linked gate, bridge, or door.
   */
  function applyTargetLink(lvl, targetId, isActive) {
    if (!targetId) return;
    if (lvl.gates) {
      const gate = lvl.gates.find((g) => g.id === targetId);
      if (gate) {
        gate.open = isActive;
        if (gate.timed && isActive) gate.timer = gate.duration || 8;
      }
    }
    if (lvl.rotatingBridges) {
      const bridge = lvl.rotatingBridges.find((b) => b.id === targetId);
      if (bridge) bridge.connected = isActive;
    }
  }

  /**
   * Checks whether a channel is currently allowed to carry water,
   * accounting for gates, rotatable channels, rotating bridges, moving platforms, and sand blockages.
   * Returns { allowed: boolean, multiplier: number, reason: string | null }
   */
  function evaluateChannelConditions(lvl, ch) {
    let multiplier = 1;

    // Hidden pathway check
    if (ch.hidden) {
      return { allowed: false, multiplier: 0, reason: null };
    }

    // Gate check
    if (ch.gateId && lvl.gates) {
      const gate = lvl.gates.find((g) => g.id === ch.gateId);
      if (gate && !gate.open) {
        return { allowed: false, multiplier: 0, reason: `Gate "${gate.label}" is closed` };
      }
    }

    // Rotatable channel check
    if (ch.rotatorId && lvl.rotators) {
      const rot = lvl.rotators.find((r) => r.id === ch.rotatorId);
      if (rot && rot.state !== ch.rotatorState) {
        return { allowed: false, multiplier: 0, reason: null };
      }
    }

    // Rotating bridge check
    if (ch.bridgeId && lvl.rotatingBridges) {
      const br = lvl.rotatingBridges.find((b) => b.id === ch.bridgeId);
      if (br && !br.connected) {
        return { allowed: false, multiplier: 0, reason: `Bridge "${br.label}" is disconnected` };
      }
    }

    // Moving platform alignment check
    if (ch.movingPlatformId && lvl.movingPlatforms) {
      const mp = lvl.movingPlatforms.find((m) => m.id === ch.movingPlatformId);
      if (mp && !mp.aligned) {
        return { allowed: false, multiplier: 0, reason: null };
      }
    }

    // Sand blockage check
    if (ch.blockageId && lvl.sandBlockages) {
      const sb = lvl.sandBlockages.find((s) => s.id === ch.blockageId);
      if (sb && !sb.cleared) {
        return { allowed: false, multiplier: 0, reason: "Sand blockage obstructing channel" };
      }
    }

    // Wind zone penalty on exposed channels
    if (ch.windZoneId && lvl.windZones) {
      const wz = lvl.windZones.find((w) => w.id === ch.windZoneId);
      if (wz) {
        multiplier *= Math.max(0.45, 1 - wz.strength * (wz.penalty || 0.4));
      }
    }

    return { allowed: true, multiplier, reason: null };
  }

  /**
   * Handles player clicks on Phase 3 mechanisms.
   * Returns { handled: boolean, soundType: string, message: string | null }
   */
  function handleMechanismClick(lvl, x, y) {
    if (!lvl) return { handled: false };

    // 1. Limited-use Mechanical Switches
    if (lvl.switches) {
      for (const sw of lvl.switches) {
        if (Math.hypot(x - sw.x, y - sw.y) <= 22) {
          if (sw.usesLeft <= 0) {
            return {
              handled: true,
              soundType: "error",
              message: `Switch "${sw.label}" has no uses remaining!`,
            };
          }
          sw.usesLeft -= 1;
          sw.active = !sw.active;
          applyTargetLink(lvl, sw.targetId, sw.active);
          if (sw.linkedTargetId) {
            applyTargetLink(lvl, sw.linkedTargetId, !sw.active);
          }
          return {
            handled: true,
            soundType: "switch",
            message: `${sw.label} toggled (${sw.usesLeft} uses left)`,
          };
        }
      }
    }

    // 2. Rotatable Water Channels
    if (lvl.rotators) {
      for (const rot of lvl.rotators) {
        if (Math.hypot(x - rot.x, y - rot.y) <= 24) {
          rot.state = (rot.state + 1) % (rot.states || 2);
          return {
            handled: true,
            soundType: "diverter",
            message: `Channel rotated to ${rot.labels ? rot.labels[rot.state] : "next path"}`,
          };
        }
      }
    }

    // 3. Adjustable / Timed Gates (directly clickable if manual)
    if (lvl.gates) {
      for (const g of lvl.gates) {
        if (g.manual && Math.hypot(x - g.x, y - g.y) <= 22) {
          g.open = !g.open;
          if (g.timed && g.open) g.timer = g.duration || 8;
          return {
            handled: true,
            soundType: "switch",
            message: `Gate "${g.label}" ${g.open ? "opened" : "closed"}`,
          };
        }
      }
    }

    // 4. Temporary Sand Blockages (click to clear)
    if (lvl.sandBlockages) {
      for (const sb of lvl.sandBlockages) {
        if (!sb.cleared && Math.hypot(x - sb.x, y - sb.y) <= 24) {
          sb.hp = (sb.hp ?? 2) - 1;
          if (sb.hp <= 0) {
            sb.cleared = true;
            return {
              handled: true,
              soundType: "clear",
              message: "Sand blockage cleared!",
            };
          }
          return {
            handled: true,
            soundType: "click",
            message: "Clearing sand blockage... click again!",
          };
        }
      }
    }

    // 5. Secret Runes & Hidden Treasures (unlock hidden pathways or relics)
    if (lvl.secretRunes) {
      for (const sr of lvl.secretRunes) {
        if (!sr.unlocked && Math.hypot(x - sr.x, y - sr.y) <= 24) {
          sr.unlocked = true;
          if (lvl.channels && sr.channelId) {
            const secretCh = lvl.channels.find((c) => c.id === sr.channelId);
            if (secretCh) secretCh.hidden = false;
          }
          if (sr.rewardReserve && lvl.basins) {
            const spring = lvl.basins.find((b) => b.isSource);
            if (spring) {
              spring.level = Math.min(spring.capacity, spring.level + sr.rewardReserve);
            }
          }
          return {
            handled: true,
            soundType: "relic",
            relicId: sr.relicId || null,
            secretId: sr.id,
            storyClue: sr.storyClue || null,
            x: sr.x,
            y: sr.y,
            message: sr.discoveryText || "Secret Aquifer Pathway revealed!",
          };
        }
      }
    }

    return { handled: false };
  }

  /**
   * Renders all Phase 3 interactive mechanisms and environmental challenges.
   */
  function renderMechanisms(ctx, lvl, theme, time) {
    if (!lvl) return;

    // Hidden Chambers & Treasure Rooms (golden doors -> glowing crystal treasure alcoves)
    if (lvl.secretChambers) {
      lvl.secretChambers.forEach((sc) => {
        const linkedRune = lvl.secretRunes && lvl.secretRunes.find((r) => r.id === sc.runeId);
        const isOpen = Boolean(linkedRune && linkedRune.unlocked);
        ctx.save();
        // Outer golden temple archway
        ctx.fillStyle = "#2b1d12";
        ctx.strokeStyle = isOpen ? "#ffe07d" : "#b88435";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(sc.x - sc.w / 2, sc.y - sc.h / 2, sc.w, sc.h, [18, 18, 4, 4]);
        ctx.fill();
        ctx.stroke();

        if (!isOpen) {
          // Sealed ancient golden door with faint turquoise rune seam
          const doorGrad = ctx.createLinearGradient(sc.x - sc.w / 2, sc.y - sc.h / 2, sc.x + sc.w / 2, sc.y + sc.h / 2);
          doorGrad.addColorStop(0, "#a8732a");
          doorGrad.addColorStop(0.5, "#6b4418");
          doorGrad.addColorStop(1, "#45290d");
          ctx.fillStyle = doorGrad;
          ctx.beginPath();
          ctx.roundRect(sc.x - sc.w / 2 + 4, sc.y - sc.h / 2 + 4, sc.w - 8, sc.h - 8, [14, 14, 2, 2]);
          ctx.fill();

          const shimmer = 0.4 + 0.4 * Math.sin(time * 2.6);
          ctx.strokeStyle = `rgba(105, 245, 255, ${shimmer})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(sc.x, sc.y - sc.h / 2 + 10);
          ctx.lineTo(sc.x, sc.y + sc.h / 2 - 6);
          ctx.stroke();
        } else {
          // Open Treasure Room: glowing turquoise crystals + golden treasure pedestal
          const glow = ctx.createRadialGradient(sc.x, sc.y, 4, sc.x, sc.y, sc.w * 0.75);
          glow.addColorStop(0, "rgba(105, 245, 255, 0.45)");
          glow.addColorStop(0.6, "rgba(244, 200, 91, 0.2)");
          glow.addColorStop(1, "rgba(10, 18, 40, 0.9)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.roundRect(sc.x - sc.w / 2 + 4, sc.y - sc.h / 2 + 4, sc.w - 8, sc.h - 8, [14, 14, 2, 2]);
          ctx.fill();

          // Turquoise Crystal Shards
          ctx.fillStyle = "#69f5ff";
          ctx.beginPath();
          ctx.moveTo(sc.x - sc.w * 0.28, sc.y + sc.h * 0.34);
          ctx.lineTo(sc.x - sc.w * 0.2, sc.y - sc.h * 0.05);
          ctx.lineTo(sc.x - sc.w * 0.12, sc.y + sc.h * 0.34);
          ctx.closePath();
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(sc.x + sc.w * 0.14, sc.y + sc.h * 0.34);
          ctx.lineTo(sc.x + sc.w * 0.22, sc.y - sc.h * 0.08);
          ctx.lineTo(sc.x + sc.w * 0.3, sc.y + sc.h * 0.34);
          ctx.closePath();
          ctx.fill();

          // Pedestal & Golden Treasure Icon
          ctx.fillStyle = "#d9a44c";
          ctx.fillRect(sc.x - 12, sc.y + 8, 24, sc.h * 0.28);
          ctx.fillStyle = "#ffe588";
          ctx.font = "bold 18px Georgia, serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(sc.treasureIcon || "✦", sc.x, sc.y - 4);
        }
        ctx.restore();
      });
    }

    // Secret Runes (glowing cyan-gold glyphs concealing hidden conduits)
    if (lvl.secretRunes) {
      lvl.secretRunes.forEach((sr) => {
        ctx.save();
        const pulse = 0.55 + 0.45 * Math.sin(time * 3.5);
        ctx.shadowColor = sr.unlocked ? "#ffe07d" : "#5cf2ff";
        ctx.shadowBlur = sr.unlocked ? 14 : 10 * pulse;
        ctx.fillStyle = sr.unlocked ? "#ffe07d" : `rgba(110, 248, 255, ${0.6 + 0.4 * pulse})`;
        ctx.font = "bold 18px Georgia, serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(sr.glyph || "◈", sr.x, sr.y);
        ctx.restore();
      });
    }

    // Moving Platforms
    if (lvl.movingPlatforms) {
      lvl.movingPlatforms.forEach((mp) => {
        ctx.save();
        if (mp.aligned) {
          ctx.shadowColor = "#ffd35c";
          ctx.shadowBlur = 12;
        }
        ctx.fillStyle = mp.aligned ? theme.stoneLight : theme.stoneBase;
        ctx.strokeStyle = mp.aligned ? "#69f5ff" : theme.accentGold;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(mp.x - mp.w / 2, mp.y - mp.h / 2, mp.w, mp.h, 6);
        ctx.fill();
        ctx.stroke();

        // Channel groove & bronze end-cap rivets
        ctx.fillStyle = mp.aligned ? "#36dcff" : "#26160c";
        ctx.fillRect(mp.x - mp.w / 2 + 4, mp.y - 4, mp.w - 8, 8);
        ctx.fillStyle = theme.accentGold;
        ctx.fillRect(mp.x - mp.w / 2, mp.y - mp.h / 2, 5, mp.h);
        ctx.fillRect(mp.x + mp.w / 2 - 5, mp.y - mp.h / 2, 5, mp.h);
        ctx.restore();
      });
    }

    // Rotating Bridges
    if (lvl.rotatingBridges) {
      lvl.rotatingBridges.forEach((rb) => {
        ctx.save();
        if (rb.connected) {
          ctx.shadowColor = "#ffd35c";
          ctx.shadowBlur = 14;
        }
        ctx.translate(rb.x, rb.y);
        ctx.rotate(rb.angle);
        ctx.fillStyle = theme.stoneBase;
        ctx.strokeStyle = rb.connected ? "#69f5ff" : theme.accentGold;
        ctx.lineWidth = 2;
        ctx.fillRect(0, -8, rb.length, 16);
        ctx.strokeRect(0, -8, rb.length, 16);

        // Aqueduct channel groove & bronze pivot gear
        ctx.fillStyle = rb.connected ? "#36dcff" : "#26160c";
        ctx.fillRect(4, -3, rb.length - 8, 6);
        ctx.fillStyle = "#c98c2b";
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
    }

    // Water Gates (Stone Jambs + Sliding Bronze Portcullis)
    if (lvl.gates) {
      lvl.gates.forEach((g) => {
        ctx.save();
        if (g.open) {
          ctx.shadowColor = "#69f5ff";
          ctx.shadowBlur = 14;
        }
        const openFrac = g.animOpen !== undefined ? g.animOpen : g.open ? 1 : 0;
        const gateH = 26 - openFrac * 20;

        // Stone Gate Jambs
        ctx.fillStyle = theme.stoneDark;
        ctx.strokeStyle = theme.accentGold;
        ctx.lineWidth = 1.5;
        ctx.fillRect(g.x - 8, g.y - 16, 16, 5);
        ctx.strokeRect(g.x - 8, g.y - 16, 16, 5);
        ctx.fillRect(g.x - 8, g.y + 11, 16, 5);
        ctx.strokeRect(g.x - 8, g.y + 11, 16, 5);

        // Sliding Portcullis Door
        ctx.fillStyle = g.open ? "rgba(76, 242, 255, 0.35)" : "#8c3b2b";
        ctx.strokeStyle = g.open ? "#69f5ff" : theme.accentGold;
        ctx.lineWidth = 2;
        ctx.fillRect(g.x - 5, g.y - gateH / 2, 10, gateH);
        ctx.strokeRect(g.x - 5, g.y - gateH / 2, 10, gateH);

        ctx.fillStyle = "#fff1b8";
        ctx.font = "bold 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        const tag = g.timed && g.open ? `${g.label} (${Math.ceil(g.timer)}s)` : g.label;
        ctx.fillText(tag, g.x, g.y - 22);
        ctx.restore();
      });
    }

    // Rotatable Channels
    if (lvl.rotators) {
      lvl.rotators.forEach((rot) => {
        ctx.save();
        ctx.translate(rot.x, rot.y);
        ctx.fillStyle = "#162b5c";
        ctx.strokeStyle = theme.accentGold;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.rotate(rot.state * (Math.PI / 2));
        ctx.strokeStyle = "#69f5ff";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(12, 0);
        ctx.stroke();
        ctx.restore();

        if (rot.labels) {
          ctx.fillStyle = "#ffe8a3";
          ctx.font = "bold 10px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(rot.labels[rot.state], rot.x, rot.y - 24);
        }
      });
    }

    // Limited-Use Switches (Octagonal Bronze Rune Plate)
    if (lvl.switches) {
      lvl.switches.forEach((sw) => {
        ctx.save();
        if (sw.active && sw.usesLeft > 0) {
          ctx.shadowColor = "#ffd35c";
          ctx.shadowBlur = 14;
        }
        const r = 16;
        ctx.fillStyle = sw.usesLeft > 0 ? (sw.active ? "#1f7db8" : "#18326e") : "#3b2c26";
        ctx.strokeStyle = sw.usesLeft > 0 ? theme.accentGold : "#7a6358";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          const px = sw.x + Math.cos(a) * r;
          const py = sw.y + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Inner bronze ring
        ctx.strokeStyle = sw.usesLeft > 0 ? "rgba(255, 241, 184, 0.45)" : "rgba(122, 99, 88, 0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, 10, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#fff4cc";
        ctx.font = "bold 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${sw.usesLeft}`, sw.x, sw.y);

        ctx.textBaseline = "alphabetic";
        ctx.fillText(sw.label, sw.x, sw.y - 21);
        ctx.restore();
      });
    }

    // Pressure Plates (Stone Plinth + Glowing Glyph Plate)
    if (lvl.pressurePlates) {
      lvl.pressurePlates.forEach((pp) => {
        ctx.save();
        const pressY = (pp.pressAnim || 0) * 3.5;
        // Sandstone Plinth Base
        ctx.fillStyle = theme.stoneDark;
        ctx.fillRect(pp.x - 21, pp.y + 3, 42, 6);

        if (pp.active) {
          ctx.shadowColor = "#69f5ff";
          ctx.shadowBlur = 12;
        }
        ctx.fillStyle = pp.active ? "#5cf2ff" : "#6e4c29";
        ctx.strokeStyle = theme.accentGold;
        ctx.lineWidth = 2;
        ctx.fillRect(pp.x - 18, pp.y - 5 + pressY, 36, 10 - pressY * 0.4);
        ctx.strokeRect(pp.x - 18, pp.y - 5 + pressY, 36, 10 - pressY * 0.4);
        ctx.fillStyle = "#ffe8a3";
        ctx.font = "bold 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(pp.label, pp.x, pp.y - 10);
        ctx.restore();
      });
    }

    // Sand Blockages (Layered Dune Ripples & Smooth Clearing Dissolve)
    if (lvl.sandBlockages) {
      lvl.sandBlockages.forEach((sb) => {
        const anim = sb.clearAnim || 0;
        if (sb.cleared && anim >= 1) return;
        ctx.save();
        if (sb.cleared) {
          ctx.globalAlpha = Math.max(0, 1 - anim);
          ctx.translate(sb.x, sb.y + 8);
          ctx.scale(1 + anim * 0.3, Math.max(0.1, 1 - anim));
          ctx.translate(-sb.x, -(sb.y + 8));
        }
        const sGrad = ctx.createLinearGradient(sb.x, sb.y - 16, sb.x, sb.y + 10);
        sGrad.addColorStop(0, "#f0bd6b");
        sGrad.addColorStop(1, "#a66d28");
        ctx.fillStyle = sGrad;
        ctx.strokeStyle = "#5c3614";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sb.x - 22, sb.y + 10);
        ctx.quadraticCurveTo(sb.x - 8, sb.y - 18, sb.x + 2, sb.y - 12);
        ctx.quadraticCurveTo(sb.x + 12, sb.y - 6, sb.x + 22, sb.y + 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Sand ripples
        ctx.strokeStyle = "rgba(92, 54, 20, 0.42)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(sb.x - 12, sb.y + 3);
        ctx.quadraticCurveTo(sb.x, sb.y - 3, sb.x + 11, sb.y + 4);
        ctx.stroke();

        if (!sb.cleared) {
          ctx.fillStyle = "#fff1b8";
          ctx.font = "bold 9px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("SAND (CLICK)", sb.x, sb.y - 16);
        }
        ctx.restore();
      });
    }

    // Wind Zones
    if (lvl.windZones) {
      lvl.windZones.forEach((wz) => {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 224, 150, ${0.18 + wz.strength * 0.35})`;
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          const wy = wz.y - 14 + i * 14;
          const offset = (time * 80 + i * 25) % wz.w;
          ctx.beginPath();
          ctx.moveTo(wz.x + offset, wy);
          ctx.lineTo(wz.x + Math.min(wz.w, offset + 26), wy - 3);
          ctx.stroke();
        }
        ctx.restore();
      });
    }

    // Guardian Sentries (Patrol Track, Scan Cone & Sentinel Body)
    if (lvl.sentries) {
      lvl.sentries.forEach((s) => {
        ctx.save();
        // Visible patrol track & bound markers
        ctx.strokeStyle = "rgba(255, 195, 92, 0.38)";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y + 18);
        ctx.lineTo(s.x2, s.y + 18);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = "rgba(255, 195, 92, 0.65)";
        [s.x1, s.x2].forEach((bx) => {
          ctx.beginPath();
          ctx.arc(bx, s.y + 18, 3, 0, Math.PI * 2);
          ctx.fill();
        });

        // Directional Forward Scan Cone + Scanning Aura
        const dir = s.dir || 1;
        const rad = s.radius || 38;
        const bobY = Math.sin(time * 4.5 + s.x * 0.05) * 1.6;
        const scanGrad = ctx.createRadialGradient(s.x, s.y + bobY, 4, s.x, s.y + bobY, rad);
        scanGrad.addColorStop(0, "rgba(255, 96, 72, 0.36)");
        scanGrad.addColorStop(1, "rgba(255, 96, 72, 0)");
        ctx.fillStyle = scanGrad;
        ctx.beginPath();
        ctx.arc(s.x, s.y + bobY, rad, 0, Math.PI * 2);
        ctx.fill();

        const coneStart = dir > 0 ? -0.45 : Math.PI - 0.45;
        const coneEnd = dir > 0 ? 0.45 : Math.PI + 0.45;
        ctx.fillStyle = "rgba(255, 118, 84, 0.22)";
        ctx.beginPath();
        ctx.moveTo(s.x, s.y + bobY - 4);
        ctx.arc(s.x, s.y + bobY - 4, rad * 1.28, coneStart, coneEnd);
        ctx.closePath();
        ctx.fill();

        // Sentinel Armored Body
        ctx.fillStyle = "#4d271a";
        ctx.strokeStyle = "#ffd35c";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(s.x - 10, s.y + bobY - 12, 20, 28, 5);
        ctx.fill();
        ctx.stroke();

        // Glowing Eye / Crown
        const eyePulse = 3.2 + Math.sin(time * 7) * 0.6;
        ctx.fillStyle = "#ff5c47";
        ctx.shadowColor = "#ff5c47";
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(s.x + dir * 4, s.y + bobY - 4, eyePulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = "#ffd7b5";
        ctx.font = "bold 9px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(s.label || "GUARDIAN", s.x, s.y + bobY - 20);
        ctx.restore();
      });
    }
  }

  /**
   * Checks whether a pump can be activated based on multi-stage logical order
   * (prerequisite pump active or upstream basin filled).
   */
  function canActivatePump(lvl, pump) {
    if (!lvl || !pump) return { allowed: true };
    if (pump.requiresPumpId && lvl.pumps) {
      const prereq = lvl.pumps.find((p) => p.id === pump.requiresPumpId);
      if (prereq && !prereq.active) {
        return {
          allowed: false,
          message: `Logical Order: Activate ${prereq.label} before ${pump.label}!`,
        };
      }
    }
    if (pump.requiresBasin && lvl.basins) {
      const b = lvl.basins.find((x) => x.id === pump.requiresBasin.basinId);
      const minLvl = pump.requiresBasin.minLevel ?? 4;
      if (b && b.level < minLvl) {
        return {
          allowed: false,
          message: `Sequence Locked: Fill ${pump.requiresBasin.label || b.id} before activating ${pump.label}!`,
        };
      }
    }
    return { allowed: true };
  }

  /**
   * Generates a progress-aware logical hint based on current puzzle state.
   */
  function getContextualHint(lvl) {
    if (!lvl) return "";
    if (lvl.sandBlockages) {
      const blocked = lvl.sandBlockages.find((s) => !s.cleared);
      if (blocked) return "A sand blockage is obstructing a channel — click it to clear the path!";
    }
    if (lvl.diverters) {
      for (const d of lvl.diverters) {
        const activeOut = lvl.channels.find((c) => c.fromDiverter === d.id && c.diverterState === d.state);
        if (activeOut && activeOut.toBasin) {
          const b = lvl.basins.find((x) => x.id === activeOut.toBasin);
          if (b && b.isOverflow) {
            return `Diverter "${d.labels[d.state]}" is currently routing water into a Sand Pit! Switch it first.`;
          }
        }
      }
    }
    if (lvl.rotatingBridges) {
      const disconnected = lvl.rotatingBridges.find((rb) => !rb.connected);
      if (disconnected) {
        return `Bridge "${disconnected.label}" is disconnected — fill its linked Pressure Plate cistern to lower it.`;
      }
    }
    if (lvl.gates) {
      const closedGate = lvl.gates.find((g) => !g.open);
      if (closedGate) {
        if (closedGate.requiresPressure) {
          return `Gate "${closedGate.label}" requires a reservoir to reach ${Math.round(closedGate.requiresPressure.threshold * 100)}% pressure.`;
        }
        return `Gate "${closedGate.label}" is sealed — check its linked Switch or Pressure Plate.`;
      }
    }
    if (lvl.pumps && lvl.pumps.every((p) => !p.active)) {
      return "Activate an Archimedes Screw (click or press 1–6) to start lifting water.";
    }
    return lvl.hint || lvl.objective;
  }

  /**
   * Evaluates optional secondary objective if defined on a level.
   */
  function evaluateSecondaryObjective(lvl, remainingSpring) {
    if (!lvl || !lvl.secondaryObjective) return null;
    const sec = lvl.secondaryObjective;
    let completed = false;
    if (sec.type === "reserve") {
      completed = remainingSpring >= (sec.minReserve || 25);
    } else if (sec.type === "no_waste") {
      const pit = lvl.basins.find((b) => b.isOverflow);
      completed = !pit || pit.level < 1;
    } else if (sec.type === "secret_rune") {
      completed = Boolean(lvl.secretRunes && lvl.secretRunes.some((r) => r.unlocked));
    }
    return { label: sec.label, completed };
  }

  return {
    updateMechanisms,
    evaluateChannelConditions,
    handleMechanismClick,
    canActivatePump,
    renderMechanisms,
    getContextualHint,
    evaluateSecondaryObjective,
  };
})();
