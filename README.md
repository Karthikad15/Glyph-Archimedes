# Obelisk-Etching Archimedes

A browser-based 2D fantasy-Egyptian hydro-physics puzzle adventure built exclusively with **HTML5, CSS3, Vanilla JavaScript, and HTML5 Canvas**.

---

## Game Overview

For centuries, the golden aqueducts of the Ancient Kingdom have lain silent beneath the desert sands. As the Master Engineer, you must operate bronze **Archimedes screw pumps**, redirect **sluice diverters**, unlock **conditional water gates**, outwit **patrolling Guardian Sentries**, and channel living turquoise waters to awaken the **Sacred Obelisks**.

---

## Objectives

- **Primary Objective**: Fill every target Obelisk Well to `100%` before the Spring Reserve runs dry.
- **Optional Secondary Objectives**: Preserve reserve water, avoid wasting water in Sand Pits, or uncover hidden Secret Aquifer Runes for bonus recognition.
- **Collectibles & Achievements**: Discover all 5 hidden ancient relics across the five chambers and unlock all 7 achievements.

---

## Key Features

- **Cinematic Opening & Guided Interactive Tutorial**: Story introduction with skip option, plus a 5-step interactive tutorial with animated Canvas spotlights.
- **Multi-Layered Fantasy-Egyptian Megacity**: Offscreen-cached palaces, pyramids, floating sky-islands, elevated aqueducts, rotating astronomical rings, water wheels, waterfalls, and parallax depth.
- **Advanced Water Physics & Mechanisms**: Hydrostatic pressure scaling, gravity-fed reservoir transfers, glowing water parcels, leakage diagnostics, timed gates, pressure plates, rotating bridges, moving platforms, sand blockages, and wind zones.
- **Difficulty & Accessibility**: `Explorer`, `Adventurer`, and `Master` difficulty modes, Reduced Motion mode, customizable Activate Key binding, separate Music/Ambience and SFX volume sliders, Fullscreen toggle, and confirmation dialogs.
- **Persistent Progression (`localStorage`)**: Saves unlocked chambers, star ratings, best completion records, collected relics, achievements, and player preferences across browser refreshes.

---

## Controls

| Action | Mouse | Keyboard |
|---|---|---|
| Operate Mechanism / Clear Sand | `Click` on Canvas or Console button | `Space` / `E` (or `F` / `Enter` if customized) |
| Toggle Archimedes Screws 1–6 | `Click` Screw or Console button | `1` – `6` |
| Cycle Selected Mechanism | Hover / Click | `Tab`, `←`, `→` |
| Contextual Puzzle Hint | Click `?` in HUD | `H` |
| Pause / Resume | Click `❚❚` in HUD | `P` or `Esc` |
| Restart Chamber | Click `↻` in HUD | `R` |

---

## Five-Level Progression

1. **Chamber I – Forgotten Oasis** *(Beginner)*: Introduces two Archimedes screw pumps, sequential reservoir lifting, and a hidden inscription (*Tablet of Archimedes*).
2. **Chamber II – Golden Aqueducts** *(Intermediate)*: Introduces three interconnected pumps, directional diverters, a timed water gate, Sand Pit hazard, and twin obelisk cisterns.
3. **Chamber III – The Guardian Citadel** *(Challenging)*: Introduces four pumps, two pressure-plate gates, a timed gate, and a patrolling Guardian Sentry that disrupts active pumps in its scan radius.
4. **Chamber IV – The Shattered Labyrinth** *(Hard)*: Introduces five pumps, dual water sources, a leaking reservoir, moving platform, rotating bridge, wind zone, and a secret underground water chamber.
5. **Chamber V – The Eternal Obelisk** *(Master)*: Combines six pumps, dual sources, three obelisk cisterns (Solar, Eternal, Lunar), pressure plates, timed gates, moving platform, rotating bridge, wind zone, and a Guardian Sentry.
*(Also includes **Chamber DEMO – Mechanism Sanctuary** in Level Selection for testing all mechanisms.)*

---

## Technologies Used

- **HTML5** & **HTML5 Canvas 2D** (HiDPI scaling & offscreen backdrop caching)
- **CSS3** (Responsive 16:9 viewport layout, royal-blue & gold UI theme, Reduced Motion support)
- **Vanilla JavaScript** (`worldRenderer.js`, `puzzleEngine.js`, `script.js` — zero external frameworks)
- **Web Audio API** (Synthesized sound effects, water-flow ambience, and per-chamber drones)
- **Browser `localStorage`** (Persistent save data and user preferences)

---

## How to Run

1. **Direct Browser Launch**: Double-click `index.html` (or drag it into any modern web browser such as Chrome, Edge, or Firefox).
2. **Local Static Server** *(optional)*: Serve the project folder with any static HTTP server and open `index.html`.

---

## Project Structure

```text
.
├── index.html          # Main HTML document, HUD, overlays, and modals
├── style.css           # Royal-blue & gold theme, responsive layout, animations
├── worldRenderer.js    # Multi-layer sky, cached megacity, waterfalls & nature renderer
├── puzzleEngine.js     # Reusable gates, switches, bridges, sentries, relics & hints
├── script.js           # Game loop, water physics, levels, audio, UI & persistence
├── README.md           # Project documentation
└── assets/             # Media asset directories (images/, sprites/, sounds/)
```
