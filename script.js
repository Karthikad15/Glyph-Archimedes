"use strict";

/**
 * Obelisk-Etching Archimedes
 * Entry point and canvas initialization.
 */

const GAME_CONFIG = {
  title: "Obelisk-Etching Archimedes",
  width: 960,
  height: 540,
};

/**
 * Renders a simple placeholder screen to verify that the
 * HTML5 Canvas, CSS, and JavaScript are connected properly.
 *
 * @param {CanvasRenderingContext2D} ctx
 */
function renderPlaceholder(ctx) {
  ctx.clearRect(0, 0, GAME_CONFIG.width, GAME_CONFIG.height);

  // Background
  ctx.fillStyle = "#20242c";
  ctx.fillRect(0, 0, GAME_CONFIG.width, GAME_CONFIG.height);

  // Subtle inner frame
  ctx.strokeStyle = "#3a4150";
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, GAME_CONFIG.width - 32, GAME_CONFIG.height - 32);

  // Title text
  ctx.fillStyle = "#e6c98a";
  ctx.font = "bold 32px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(
    GAME_CONFIG.title,
    GAME_CONFIG.width / 2,
    GAME_CONFIG.height / 2 - 16
  );

  // Status subtitle
  ctx.fillStyle = "#a9b2c3";
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillText(
    "Project initialized — ready for gameplay implementation",
    GAME_CONFIG.width / 2,
    GAME_CONFIG.height / 2 + 24
  );
}

/**
 * Initializes the game canvas once the DOM is ready.
 */
function init() {
  const canvas = document.getElementById("game-canvas");
  if (!canvas) {
    console.error("Game canvas element (#game-canvas) not found.");
    return;
  }

  canvas.width = GAME_CONFIG.width;
  canvas.height = GAME_CONFIG.height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    console.error("Failed to acquire 2D rendering context.");
    return;
  }

  renderPlaceholder(ctx);
}

document.addEventListener("DOMContentLoaded", init);
