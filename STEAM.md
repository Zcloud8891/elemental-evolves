# Elemental Evolves — Steam Release Checklist

**Target:** Modern 90s base-building RTS aimed at Steam release quality.
**Identity (locked):** Five lands — **Fire, Water, Earth, Light, Dark** — auto-spawning cores, kills feed evolution, units march, breaking the enemy wall wins. All original art, unit designs, names, and UI.

---

## What Steam Release Quality Means Here

1. **Performance:** Steady **60 fps** (and strong 1% lows) at **1920x1080** and **1280x800** (Steam Deck native) during peak army clashes with explosions, smoke, unit lights, and glowing terrain veins. Zero console errors or failed asset loads.
2. **Core Loop & Balance:** All five lands play distinctly (Fire = fast/splash, Water = shove/slow, Earth = armored/root, Light = mend/geodesic, Dark = poison/execute). No land wins or loses almost every time in simulated matchups.
3. **RTS Controls & Camera:** Full desktop mouse + keyboard (box select, right-click move/attack, control groups 1–5, WASD/arrow/edge-pan camera, minimap click/drag) **plus** gamepad / Steam Deck bindings.
4. **Game Feel & Art Bar:** Isometric / elevated camera, functional realism with readable silhouettes at distance, muted-but-saturated palette (dark steel/charcoal bases with high-contrast elemental glow), angular military + bio-tech structures, chunky spark-heavy explosions, smoke, unit lights, and clean faction-colored RTS HUD.
5. **First Ten Minutes:** A new player understands cores, claiming, building, evolving, and breaking the wall within 60 seconds without a wall of text.
6. **Desktop Basics:** Settings menu (master/music/SFX volume, fullscreen, resolution/scale, reduced shake), real pause (including auto-pause on focus loss), run saves / resume, and a proper end-of-run victory/defeat screen with match stats and rematch.
7. **Depth & Replayability:** Skirmish map set, 5-land roster, difficulty tiers (Calm / Even / Fierce), unlockable skirmish mutators or campaign stages (scope proposed to Jeremy before building).
8. **Packaging & Steamworks:** Offline desktop wrapper (Tauri or Electron), zero network dependency, Steamworks achievements and Steam Cloud saves.
9. **Store Kit:** Steam-spec capsule art (fetched from current Steamworks docs), 1920x1080 screenshots, short/long descriptions, tags, and trailer shot list.

---

## Gap List vs. Current Lab Build (`elementalevolves.grok.me`)

| Area | Current Lab Build | Steam Bar Gap |
|------|-------------------|---------------|
| Source & Build | Compiled bundle vendored in `assets/`; no editable source at repo root | Clean TypeScript + Vite RTS source tree in `rts/` (root Pages build untouched) |
| Camera & Art | Portrait-first 2D top-down over static JPG floor; simple vector shapes | Isometric/elevated camera, weathered sci-fi + bio-tech structures, distinct silhouettes, spark/smoke VFX, terrain lighting |
| Controls | Tap-to-march / hold-to-charge mobile input | Box select, right-click move/attack, control groups, keyboard camera, minimap nav, plus Steam Deck gamepad |
| Base Building & Cores | Auto-spawning core only | Buildable structures (Relay/Spire/Turret), claimable neutral cores, tactical territory control |
| Desktop Basics | Mute toggle + tab-hide pause in `ship.js`; no settings/resolution/saves | Full settings panel, pause overlay, match stats, rematch, local save state |
| Roster & Balance | 5 lands in lab; no automated win-rate sim | Vertical slice starts with Fire vs Water; expand to all 5 lands + headless balance sim |
| Packaging & Store | Static PWA / itch zip | Offline desktop wrapper, Steamworks SDK, store capsules + trailer |

---

## Order to Close the Gaps

- [ ] **Rung 1 — Vertical Slice (`rts/`, in progress):** One isometric skirmish map, **Fire vs Water**, playable start to finish vs AI (base building, claiming cores, auto-spawn + training, kill-fed evolution T1→T3, box select / right-click / control groups / keyboard camera, wall destruction win/loss, pause, full art + VFX pass). Verified at 1920x1080 and 1280x800 in headless Chrome.
- [ ] **Rung 2 — Full 5-Land Roster & Balance Sim:** Add Earth, Light, and Dark with distinct silhouettes, bio-tech structures, and hit mechanics; run headless matchup sims until win rates sit near 45–55%.
- [ ] **Rung 3 — Game Feel & Audio Pass:** Synthesized/original SFX (impacts, evolutions, structure build, alarms), hit-stop/micro-shake with toggle, steady 60 fps stress-tested at max army cap.
- [ ] **Rung 4 — First 10 Minutes & Desktop Basics:** Interactive 30-second onboarding hints, full settings (volume/fullscreen/scale), gamepad/Steam Deck controls, skirmish save/resume.
- [ ] **Rung 5 — Depth Proposal:** Propose skirmish maps + progression scope to Jeremy before building.
- [ ] **Rung 6 — Desktop Packaging:** Tauri/Electron offline build + Steamworks achievements and cloud saves.
- [ ] **Rung 7 — Store Kit:** Steamworks-verified capsule sizes, screenshots, copy, tags, and trailer shot list.

---

## Pass Log

### 2026-12-23 — Scale pass (`scale-pass`, off `rts-slice`)

**Done**
- Match length: AI-vs-AI matches now run **6.1–9.8 min** (was ~45 s for a Fire rush win, ~2 min otherwise). 40 seeded headless matches: all finished, min 365 s, median 493 s (8.2 min), max 578 s.
- Balance: **Fire 47.5% / Water 52.5%** over those 40 matches (19 / 21). Both sides win.
- All tuning lives in one file, `rts/src/balance.ts` (wall HP 9000, wall damage x0.04 with a late ramp, Water damage x1.2, per-commander AI settings, late all-in push at 8:00, claimed-core march delay, unit draw scale).
- Unit readability: units drawn **1.75x** bigger; new original silhouettes per land and tier (Emberling dart with flame tail, Cinderhound four-legged hound, Pyre Titan horned strider with spiked pauldrons; Tideborn droplet, Riptide Lancer long lance hull, Abyssal Leviathan whale hull with tail fluke). Team-color ground plate under every unit (Water adds an inner ring), HP bar plus tier pips always shown. Collision radii, art direction and the five lands unchanged.
- Headless balance runner: `rts/scripts/headless-sim.mjs`. Browser proof: `rts/scripts/scale-proof.mjs`.

**Proof** (`docs/proof/2026-12-23-scale-pass/`)
- Before/after: `before-battle-*.png` vs `after-battle-*.png`, `after-late-*.png`, at 1920x1080 and 1280x800.
- Full matches to a result: 1920x1080 Fire won at 6:22; 1280x800 Water won at 8:41 (`after-end-*.png`).
- FPS 1280x800: avg 60, 1% low 59.5 (whole match).
- FPS 1920x1080: avg 57.9, 1% low 29.9 (whole match). The 1% low dips come from intermittent single dropped frames; the unchanged `rts-slice` baseline shows the same ~30 dips in the same rolling window (`fps-rolling-window-check.json`). Not yet a steady 60 at 1080p.
- Console errors: 0. Failed requests: 0.
- Balance data: `balance-sim-40.json`.

**Next**
- Find and remove the intermittent 1080p dropped frames (profile render at max army).
- Rung 2: add Earth, Light, Dark with distinct silhouettes; extend the headless sim to all matchups.
- Then game feel: hit, death and evolution feedback, original SFX.
