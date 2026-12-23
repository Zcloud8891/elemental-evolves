import "./style.css";
import { sound } from "./audio";
import { Camera, clampCamera, ISO_X, ISO_Y, screenToWorld, WORLD_SIZE, worldToIso, worldToScreen } from "./iso";
import { GameRenderer } from "./render";
import { GameSim } from "./sim";
import { BuildingKind, Tier, UNIT_SPECS } from "./types";
import { HudController } from "./ui";

const params = new URLSearchParams(window.location.search);
const autoplayInit = params.get("autoplay") === "1";

const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
const ctx = canvas.getContext("2d")!;
const miniCanvas = document.getElementById("minimap-canvas") as HTMLCanvasElement;
const mctx = miniCanvas.getContext("2d")!;

const sim = new GameSim(autoplayInit);
const renderer = new GameRenderer();
if (new URLSearchParams(window.location.search).get("domterrain") !== "0") {
  const layer = renderer.terrainCanvas;
  layer.id = "terrain-layer";
  layer.style.position = "absolute";
  layer.style.left = "0";
  layer.style.top = "0";
  layer.style.transformOrigin = "0 0";
  layer.style.pointerEvents = "none";
  layer.style.background = "#090c11";
  canvas.parentElement!.insertBefore(layer, canvas);
  canvas.style.position = "relative";
  GameRenderer.domTerrain = layer;
}

const cam: Camera = { x: 0, y: 650, zoom: 1.0, shake: 0 };
let cameraPanSpeed = 820;
let viewW = window.innerWidth;
let viewH = window.innerHeight;

function centerOnWorld(wx: number, wy: number, zoom?: number): void {
  const { ix, iy } = worldToIso(wx, wy);
  cam.x = ix;
  cam.y = iy;
  if (typeof zoom === "number") cam.zoom = Math.max(0.68, Math.min(1.5, zoom));
  clampCamera(cam);
}

function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();
centerOnWorld(560, 1240, viewW <= 1320 ? 0.92 : 1.04);

let buildMode: BuildingKind | null = null;
let attackMoveMode = false;
let mouseScreen = { x: viewW * 0.5, y: viewH * 0.5 };
let mouseWorld = { wx: 900, wy: 900 };
let dragStart: { x: number; y: number } | null = null;
let boxSelect: { x1: number; y1: number; x2: number; y2: number } | null = null;
let minimapDragging = false;
const keys = new Set<string>();
const lastGroupTap: Record<number, number> = {};

const hud = new HudController(sim, {
  onBuildMode: (kind) => {
    buildMode = buildMode === kind ? null : kind;
    attackMoveMode = false;
  },
  onTrain: (tier) => {
    sim.trainUnit(sim.playerFaction, tier);
  },
  onOrderAttack: () => {
    attackMoveMode = !attackMoveMode;
    buildMode = null;
  },
  onOrderRally: () => {
    sim.marchAllPlayer();
  },
  onOrderHome: () => {
    centerOnWorld(440, 1360);
  },
  onTogglePause: () => {
    if (!sim.winner) sim.paused = !sim.paused;
  },
  onRestart: () => {
    sim.reset();
    hud.resetOverlays();
    buildMode = null;
    attackMoveMode = false;
    centerOnWorld(560, 1240);
  },
  onCameraSpeedChange: (spd) => {
    cameraPanSpeed = spd;
  },
});

function clearSelection(): void {
  for (const u of sim.units) u.selected = false;
  for (const b of sim.buildings) b.selected = false;
}

function getSelectedUnits() {
  return sim.units.filter((u) => u.selected && u.faction === sim.playerFaction);
}

canvas.addEventListener("contextmenu", (e) => e.preventDefault());

canvas.addEventListener("mousedown", (e) => {
  sound.unlock();
  mouseScreen = { x: e.clientX, y: e.clientY };
  mouseWorld = screenToWorld(e.clientX, e.clientY, cam, viewW, viewH);

  if (e.button === 0) {
    if (buildMode) {
      if (sim.placeBuilding(sim.playerFaction, buildMode, mouseWorld.wx, mouseWorld.wy)) {
        buildMode = null;
      }
      return;
    }
    if (attackMoveMode) {
      sim.issueCommand(getSelectedUnits(), "attackMove", mouseWorld.wx, mouseWorld.wy);
      attackMoveMode = false;
      return;
    }
    dragStart = { x: e.clientX, y: e.clientY };
    boxSelect = null;
  } else if (e.button === 2) {
    if (buildMode || attackMoveMode) {
      buildMode = null;
      attackMoveMode = false;
      return;
    }
    const sel = getSelectedUnits();
    if (sel.length === 0) return;

    const enemyFaction = sim.playerFaction === "fire" ? "water" : "fire";
    // Check enemy wall
    const ew = sim.walls[enemyFaction];
    if (Math.hypot(ew.x - mouseWorld.wx, ew.y - mouseWorld.wy) < ew.radius + 26) {
      sim.issueCommand(sel, "attack", ew.x, ew.y, ew.id);
      return;
    }
    // Check enemy unit
    for (const u of sim.units) {
      if (u.faction !== enemyFaction) continue;
      const r = UNIT_SPECS[u.faction][u.tier].radius + 14;
      if (Math.hypot(u.x - mouseWorld.wx, u.y - mouseWorld.wy) < r) {
        sim.issueCommand(sel, "attack", u.x, u.y, u.id);
        return;
      }
    }
    // Check enemy building
    for (const b of sim.buildings) {
      if (b.faction !== enemyFaction) continue;
      if (Math.hypot(b.x - mouseWorld.wx, b.y - mouseWorld.wy) < b.radius + 16) {
        sim.issueCommand(sel, "attack", b.x, b.y, b.id);
        return;
      }
    }
    // Check neutral core -> attack-move to claim
    for (const c of sim.cores) {
      if (Math.hypot(c.x - mouseWorld.wx, c.y - mouseWorld.wy) < 68) {
        sim.issueCommand(sel, "attackMove", c.x, c.y);
        return;
      }
    }
    // Default move
    sim.issueCommand(sel, "move", mouseWorld.wx, mouseWorld.wy);
  }
});

window.addEventListener("mousemove", (e) => {
  mouseScreen = { x: e.clientX, y: e.clientY };
  mouseWorld = screenToWorld(e.clientX, e.clientY, cam, viewW, viewH);
  if (dragStart) {
    if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) > 8) {
      boxSelect = { x1: dragStart.x, y1: dragStart.y, x2: e.clientX, y2: e.clientY };
    }
  }
});

window.addEventListener("mouseup", (e) => {
  if (e.button === 0 && dragStart) {
    if (boxSelect) {
      const minX = Math.min(boxSelect.x1, boxSelect.x2);
      const maxX = Math.max(boxSelect.x1, boxSelect.x2);
      const minY = Math.min(boxSelect.y1, boxSelect.y2);
      const maxY = Math.max(boxSelect.y1, boxSelect.y2);
      if (!e.shiftKey) clearSelection();
      for (const u of sim.units) {
        if (u.faction !== sim.playerFaction) continue;
        const { sx, sy } = worldToScreen(u.x, u.y, cam, viewW, viewH);
        if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
          u.selected = true;
        }
      }
    } else {
      // Single click select unit or building
      const mw = screenToWorld(e.clientX, e.clientY, cam, viewW, viewH);
      if (!e.shiftKey) clearSelection();
      let picked = false;
      for (const u of sim.units) {
        if (u.faction !== sim.playerFaction) continue;
        const r = UNIT_SPECS[u.faction][u.tier].radius + 14;
        if (Math.hypot(u.x - mw.wx, u.y - mw.wy) < r) {
          u.selected = true;
          picked = true;
          break;
        }
      }
      if (!picked) {
        for (const b of sim.buildings) {
          if (b.faction !== sim.playerFaction) continue;
          if (Math.hypot(b.x - mw.wx, b.y - mw.wy) < b.radius + 12) {
            b.selected = true;
            break;
          }
        }
      }
    }
    dragStart = null;
    boxSelect = null;
  }
  minimapDragging = false;
});

canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.09 : 0.92;
    cam.zoom = Math.max(0.7, Math.min(1.48, cam.zoom * factor));
    clampCamera(cam);
  },
  { passive: false }
);

// Minimap interaction
function minimapToWorld(ev: MouseEvent): { wx: number; wy: number } {
  const rect = miniCanvas.getBoundingClientRect();
  const mx = ev.clientX - rect.left;
  const my = ev.clientY - rect.top;
  const minIx = -WORLD_SIZE * ISO_X;
  const maxIx = WORLD_SIZE * ISO_X;
  const maxIy = WORLD_SIZE * 2 * ISO_Y;
  const ix = ((mx - 7) / (miniCanvas.width - 14)) * (maxIx - minIx) + minIx;
  const iy = ((my - 6) / (miniCanvas.height - 12)) * maxIy;
  const a = ix / ISO_X;
  const b = iy / ISO_Y;
  return { wx: (a + b) * 0.5, wy: (b - a) * 0.5 };
}

miniCanvas.addEventListener("contextmenu", (e) => e.preventDefault());
miniCanvas.addEventListener("mousedown", (e) => {
  const w = minimapToWorld(e);
  if (e.button === 0) {
    minimapDragging = true;
    centerOnWorld(w.wx, w.wy);
  } else if (e.button === 2) {
    sim.issueCommand(getSelectedUnits(), "attackMove", w.wx, w.wy);
  }
});
miniCanvas.addEventListener("mousemove", (e) => {
  if (minimapDragging) {
    const w = minimapToWorld(e);
    centerOnWorld(w.wx, w.wy);
  }
});

// Keyboard shortcuts & camera pan
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  keys.add(k);

  if (k === "p" || k === "escape") {
    if (buildMode || attackMoveMode) {
      buildMode = null;
      attackMoveMode = false;
    } else if (!sim.winner) {
      sim.paused = !sim.paused;
    }
    return;
  }
  if (sim.paused || sim.winner) return;

  if (k === "q") { buildMode = buildMode === "relay" ? null : "relay"; attackMoveMode = false; }
  else if (k === "w" && e.shiftKey) { buildMode = "turret"; }
  else if (k === "e") { buildMode = buildMode === "conduit" ? null : "conduit"; attackMoveMode = false; }
  else if (k === "z") sim.trainUnit(sim.playerFaction, 1);
  else if (k === "x") sim.trainUnit(sim.playerFaction, 2);
  else if (k === "c") sim.trainUnit(sim.playerFaction, 3);
  else if (k === "r") sim.marchAllPlayer();
  else if (k === " ") {
    e.preventDefault();
    centerOnWorld(440, 1360);
  } else if (k >= "1" && k <= "5") {
    const g = Number(k);
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      for (const u of sim.units) {
        if (u.group === g) u.group = null;
        if (u.selected && u.faction === sim.playerFaction) u.group = g;
      }
      sim.showBanner("CONTROL GROUP " + g + " ASSIGNED", 1.5);
    } else {
      clearSelection();
      const grp = sim.units.filter((u) => u.faction === sim.playerFaction && u.group === g);
      for (const u of grp) u.selected = true;
      const now = performance.now();
      if (grp.length > 0 && now - (lastGroupTap[g] || 0) < 350) {
        centerOnWorld(grp[0].x, grp[0].y);
      }
      lastGroupTap[g] = now;
    }
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.key.toLowerCase());
});

// FPS telemetry
const frameTimes: number[] = [];
const allFrameMs: number[] = [];
let lastTs = performance.now();
let smoothFps = 60;
let uiAccum = 0;

function computeFpsStats(): { avg: number; p1Low: number; count: number } {
  if (frameTimes.length === 0) return { avg: 60, p1Low: 60, count: 0 };
  const sorted = frameTimes.slice().sort((a, b) => b - a); // descending ms
  const avgMs = frameTimes.reduce((s, v) => s + v, 0) / frameTimes.length;
  const idx = Math.max(0, Math.floor(sorted.length * 0.01));
  const p1Ms = sorted[idx] || avgMs;
  return {
    avg: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
    p1Low: Number((1000 / Math.max(1, p1Ms)).toFixed(1)),
    count: frameTimes.length,
  };
}

// Expose clean proof/debug hook
(window as unknown as Record<string, unknown>).__eeRts = {
  getState: () => {
    const fps = computeFpsStats();
    return {
      time: Number(sim.time.toFixed(2)),
      paused: sim.paused,
      winner: sim.winner,
      fireWallHp: Math.ceil(sim.walls.fire.hp),
      waterWallHp: Math.ceil(sim.walls.water.hp),
      fireTier: sim.factions.fire.tier,
      waterTier: sim.factions.water.tier,
      fireKills: sim.factions.fire.kills,
      fireEvo: sim.factions.fire.evolutions,
      fireEssence: Math.floor(sim.factions.fire.essence),
      fireUnits: sim.countUnits("fire"),
      waterUnits: sim.countUnits("water"),
      fireBuildings: sim.buildings.filter((b) => b.faction === "fire").length,
      fireCores: sim.countCores("fire"),
      particles: sim.particles.length,
      lastEvolution: sim.lastEvolution,
      battleFocus: sim.getBattleFocus(),
      fpsAvg: fps.avg,
      fps1Low: fps.p1Low,
      frameCount: fps.count,
    };
  },
  focusWorld: (wx: number, wy: number, zoom?: number) => centerOnWorld(wx, wy, zoom),
  resetFpsWindow: () => {
    frameTimes.length = 0;
  },
  getFpsAll: () => {
    if (allFrameMs.length === 0) return { avg: 60, p1Low: 60, frames: 0 };
    const sorted = allFrameMs.slice().sort((a, b) => b - a);
    const avgMs = allFrameMs.reduce((a, v) => a + v, 0) / allFrameMs.length;
    const p1 = sorted[Math.floor(sorted.length * 0.01)] || avgMs;
    return {
      avg: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
      p1Low: Number((1000 / Math.max(1, p1)).toFixed(1)),
      frames: allFrameMs.length,
    };
  },
  getSlowFrames: () => {
    const out: { i: number; ms: number; t: number }[] = [];
    let acc = 0;
    allFrameMs.forEach((ms, i) => {
      acc += ms;
      if (ms > 20) out.push({ i, ms: Math.round(ms * 10) / 10, t: Math.round(acc / 100) / 10 });
    });
    return { total: allFrameMs.length, slow: out.length, list: out.slice(0, 80) };
  },
  setAutoplay: (on: boolean) => {
    sim.autoplay = on;
  },
  triggerBuild: (kind: BuildingKind) => {
    buildMode = kind;
  },
};

function loop(now: number): void {
  const rawMs = Math.max(1, now - lastTs);
  lastTs = now;
  const dt = Math.min(0.05, rawMs / 1000);

  if (frameTimes.length >= 600) frameTimes.shift();
  frameTimes.push(rawMs);
  allFrameMs.push(rawMs);
  smoothFps = smoothFps * 0.9 + (1000 / rawMs) * 0.1;

  // Keyboard camera pan (WASD + Arrows)
  const pan = (cameraPanSpeed / cam.zoom) * dt;
  if (keys.has("arrowleft") || keys.has("a")) cam.x -= pan;
  if (keys.has("arrowright") || keys.has("d")) cam.x += pan;
  if (keys.has("arrowup") || keys.has("w")) cam.y -= pan;
  if (keys.has("arrowdown") || keys.has("s")) cam.y += pan;
  clampCamera(cam);

  sim.step(dt);

  if (sim.cameraShakeRequest > 0) {
    cam.shake = Math.max(cam.shake, sim.cameraShakeRequest);
    sim.cameraShakeRequest = 0;
  }
  cam.shake = Math.max(0, cam.shake - dt * 28);

  renderer.render(ctx, sim, cam, viewW, viewH, {
    boxSelect,
    buildMode,
    mouseWorld,
  });
  renderer.renderMinimap(mctx, sim, cam, viewW, viewH);

  uiAccum += dt;
  if (uiAccum >= 0.08) {
    uiAccum = 0;
    hud.update(smoothFps, buildMode, attackMoveMode);
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
