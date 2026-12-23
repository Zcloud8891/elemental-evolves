import { BALANCE } from "./balance";
import { Camera, ISO_X, ISO_Y, WORLD_SIZE, worldToIso } from "./iso";
import { GameSim } from "./sim";
import {
  ActiveFaction,
  BUILDING_SPECS,
  Building,
  BuildingKind,
  CoreNode,
  LAND_THEMES,
  UNIT_SPECS,
  Unit,
  WallFort,
} from "./types";

interface Drawable {
  depth: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

export interface RenderOverlayState {
  boxSelect: { x1: number; y1: number; x2: number; y2: number } | null;
  buildMode: BuildingKind | null;
  mouseWorld: { wx: number; wy: number };
}

export class GameRenderer {
  public static domTerrain: HTMLCanvasElement | null = null;
  public terrainCanvas: HTMLCanvasElement;
  private terrainOriginX = 0;
  private terrainOriginY = 0;

  constructor() {
    this.terrainCanvas = document.createElement("canvas");
    this.buildTerrainCache();
  }

  private buildTerrainCache(): void {
    const pad = 160;
    const minIx = -WORLD_SIZE * ISO_X;
    const maxIx = WORLD_SIZE * ISO_X;
    const minIy = 0;
    const maxIy = WORLD_SIZE * 2 * ISO_Y;

    const w = Math.ceil(maxIx - minIx + pad * 2);
    const h = Math.ceil(maxIy - minIy + pad * 2);
    this.terrainCanvas.width = w;
    this.terrainCanvas.height = h;
    this.terrainOriginX = -minIx + pad;
    this.terrainOriginY = -minIy + pad;

    const ctx = this.terrainCanvas.getContext("2d")!;
    ctx.clearRect(0, 0, w, h);

    const p0 = this.toCache(0, 0);
    const p1 = this.toCache(WORLD_SIZE, 0);
    const p2 = this.toCache(WORLD_SIZE, WORLD_SIZE);
    const p3 = this.toCache(0, WORLD_SIZE);

    // Outer cliff drop shadow
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p3.x, p3.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p2.x, p2.y + 34);
    ctx.lineTo(p3.x, p3.y + 34);
    ctx.closePath();
    ctx.fillStyle = "#080b0f";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(p2.x, p2.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p1.x, p1.y + 34);
    ctx.lineTo(p2.x, p2.y + 34);
    ctx.closePath();
    ctx.fillStyle = "#0d1117";
    ctx.fill();
    ctx.restore();

    // Clip to diamond battlefield
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.clip();

    // Base weathered slate gradient (Fire basalt SW -> charcoal center -> Water frost NE)
    const grad = ctx.createLinearGradient(p3.x, p3.y, p1.x, p1.y);
    grad.addColorStop(0, "#1c1516");
    grad.addColorStop(0.28, "#181a20");
    grad.addColorStop(0.5, "#151920");
    grad.addColorStop(0.72, "#141d25");
    grad.addColorStop(1, "#12212c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Deterministic weathered ground patches & grit
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 240; i++) {
      const wx = rand() * WORLD_SIZE;
      const wy = rand() * WORLD_SIZE;
      const pt = this.toCache(wx, wy);
      const rx = 28 + rand() * 88;
      const ry = rx * 0.5;
      const isFireSide = wx < wy;
      ctx.fillStyle = isFireSide
        ? rand() < 0.5 ? "rgba(58, 30, 22, 0.14)" : "rgba(10, 12, 16, 0.22)"
        : rand() < 0.5 ? "rgba(26, 54, 72, 0.15)" : "rgba(10, 14, 19, 0.22)";
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tactical sector grid seams
    ctx.strokeStyle = "rgba(130, 155, 180, 0.065)";
    ctx.lineWidth = 1;
    const step = 150;
    for (let g = step; g < WORLD_SIZE; g += step) {
      const a = this.toCache(g, 0);
      const b = this.toCache(g, WORLD_SIZE);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      const c = this.toCache(0, g);
      const d = this.toCache(WORLD_SIZE, g);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.stroke();
    }

    // Concrete military highway connecting Fire Base <-> Center <-> Water Base
    this.drawCauseway(ctx, 220, 1580, 1580, 220, 74);
    this.drawCauseway(ctx, 900, 900, 500, 500, 46);
    this.drawCauseway(ctx, 900, 900, 1300, 1300, 46);

    // Fortified concrete pads under Home Bases & Neutral Cores
    this.drawConcretePad(ctx, 280, 1520, 170, "#3b231d");
    this.drawConcretePad(ctx, 1520, 280, 170, "#1c3647");
    this.drawConcretePad(ctx, 900, 900, 118, "#252c36");
    this.drawConcretePad(ctx, 500, 500, 96, "#252c36");
    this.drawConcretePad(ctx, 1300, 1300, 96, "#252c36");

    // Weathered blast craters
    for (let i = 0; i < 28; i++) {
      const wx = 180 + rand() * (WORLD_SIZE - 360);
      const wy = 180 + rand() * (WORLD_SIZE - 360);
      const pt = this.toCache(wx, wy);
      const r = 10 + rand() * 20;
      ctx.fillStyle = "rgba(6, 8, 11, 0.55)";
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, r, r * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(95, 110, 125, 0.16)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Grounded isometric rock outcrops along flanks
    const rocks = [
      [250, 860, 44], [320, 740, 32], [740, 250, 40], [880, 310, 28],
      [1540, 920, 46], [1460, 1060, 34], [1040, 1540, 42], [900, 1480, 30],
      [660, 1140, 26], [1140, 660, 26],
    ];
    for (const [rx, ry, sz] of rocks) {
      this.drawRockOutcrop(ctx, rx, ry, sz);
    }

    ctx.restore();

    // Crisp outer battlefield bevel border
    ctx.strokeStyle = "#323d4c";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.stroke();
  }

  private toCache(wx: number, wy: number): { x: number; y: number } {
    const { ix, iy } = worldToIso(wx, wy);
    return { x: ix + this.terrainOriginX, y: iy + this.terrainOriginY };
  }

  private drawCauseway(
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    width: number
  ): void {
    const a = this.toCache(x1, y1);
    const b = this.toCache(x2, y2);
    ctx.save();
    ctx.strokeStyle = "rgba(42, 49, 59, 0.55)";
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    ctx.strokeStyle = "rgba(92, 106, 122, 0.22)";
    ctx.lineWidth = 2;
    ctx.setLineDash([16, 18]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  private drawConcretePad(
    ctx: CanvasRenderingContext2D,
    wx: number,
    wy: number,
    radius: number,
    tint: string
  ): void {
    const p = this.toCache(wx, wy);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * radius * ISO_X * 1.15;
      const py = Math.sin(a) * radius * ISO_Y * 1.15;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(26, 31, 38, 0.85)";
    ctx.fill();
    ctx.strokeStyle = tint;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  private drawRockOutcrop(ctx: CanvasRenderingContext2D, wx: number, wy: number, sz: number): void {
    const p = this.toCache(wx, wy);
    ctx.save();
    ctx.translate(p.x, p.y);
    // Drop shadow
    ctx.fillStyle = "rgba(5, 7, 10, 0.6)";
    ctx.beginPath();
    ctx.ellipse(8, 6, sz * 1.1, sz * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Left sunlit bevel
    ctx.fillStyle = "#2b323c";
    ctx.beginPath();
    ctx.moveTo(-sz, 0);
    ctx.lineTo(-sz * 0.3, -sz * 0.72);
    ctx.lineTo(sz * 0.2, -sz * 0.35);
    ctx.lineTo(0, sz * 0.42);
    ctx.closePath();
    ctx.fill();

    // Right shadow bevel
    ctx.fillStyle = "#191e26";
    ctx.beginPath();
    ctx.moveTo(sz * 0.2, -sz * 0.35);
    ctx.lineTo(sz, -sz * 0.05);
    ctx.lineTo(sz * 0.55, sz * 0.45);
    ctx.lineTo(0, sz * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    sim: GameSim,
    cam: Camera,
    viewW: number,
    viewH: number,
    overlay: RenderOverlayState
  ): void {
    ctx.save();
    if (GameRenderer.domTerrain) {
      ctx.clearRect(0, 0, viewW, viewH);
    } else {
      ctx.fillStyle = "#090c11";
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // Apply camera transform + micro-shake
    const shakeX = cam.shake > 0.2 ? (Math.random() - 0.5) * cam.shake * 2 : 0;
    const shakeY = cam.shake > 0.2 ? (Math.random() - 0.5) * cam.shake * 2 : 0;

    ctx.translate(viewW * 0.5 + shakeX, viewH * 0.5 + shakeY);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);

    // 1. Pre-baked terrain
    if (GameRenderer.domTerrain) {
      const layer = GameRenderer.domTerrain;
      const tx = viewW * 0.5 + shakeX - cam.x * cam.zoom;
      const ty = viewH * 0.5 + shakeY - cam.y * cam.zoom;
      const t = "translate(" + tx + "px, " + ty + "px) scale(" + cam.zoom + ") translate(" + -this.terrainOriginX + "px, " + -this.terrainOriginY + "px)";
      if (layer.style.transform !== t) layer.style.transform = t;
    } else {
      ctx.drawImage(this.terrainCanvas, -this.terrainOriginX, -this.terrainOriginY);
    }

    // 2. Scorch decals
    for (const s of sim.scorches) {
      const { ix, iy } = worldToIso(s.x, s.y);
      ctx.fillStyle = "rgba(8, 7, 9, " + s.alpha.toFixed(2) + ")";
      ctx.beginPath();
      ctx.ellipse(ix, iy, s.radius * 0.9, s.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Glowing ground veins linking cores
    this.drawGroundVeins(ctx, sim);

    // 4. Unit headlights & glowing terrain lights (additive)
    this.drawGroundLights(ctx, sim);

    // 5. Command pulses
    for (const p of sim.pulses) {
      const { ix, iy } = worldToIso(p.x, p.y);
      const t = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(ix, iy, 10 + t * 34, (10 + t * 34) * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Build placement ghost
    if (overlay.buildMode) {
      this.drawBuildGhost(ctx, sim, overlay.buildMode, overlay.mouseWorld.wx, overlay.mouseWorld.wy);
    }

    // 7. Depth-sorted world entities (Cores, Walls, Buildings, Units)
    const drawables: Drawable[] = [];
    for (const c of sim.cores) {
      drawables.push({ depth: c.x + c.y, draw: (g) => this.drawCore(g, c, sim.time) });
    }
    for (const w of Object.values(sim.walls)) {
      drawables.push({ depth: w.x + w.y, draw: (g) => this.drawWall(g, w, sim.time) });
    }
    for (const b of sim.buildings) {
      drawables.push({ depth: b.x + b.y, draw: (g) => this.drawBuilding(g, b, sim.time) });
    }
    for (const u of sim.units) {
      drawables.push({ depth: u.x + u.y, draw: (g) => this.drawUnit(g, u, sim.time) });
    }
    drawables.sort((a, b) => a.depth - b.depth);
    for (const d of drawables) d.draw(ctx);

    // 8. Projectiles
    this.drawProjectiles(ctx, sim);

    // 9. Chunky spark/smoke explosions & evolution pillars
    this.drawParticles(ctx, sim);

    // 10. Floating callout texts
    ctx.save();
    ctx.font = "800 12px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    for (const t of sim.texts) {
      const { ix, iy } = worldToIso(t.x, t.y);
      ctx.globalAlpha = Math.min(1, t.life / (t.maxLife * 0.45));
      ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
      ctx.fillText(t.text, ix + 1, iy - 28 + 1);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, ix, iy - 28);
    }
    ctx.restore();

    ctx.restore();

    // 11. Screen-space box select marquee
    if (overlay.boxSelect) {
      const { x1, y1, x2, y2 } = overlay.boxSelect;
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);
      ctx.save();
      ctx.fillStyle = "rgba(255, 90, 31, 0.14)";
      ctx.strokeStyle = "#ff8547";
      ctx.lineWidth = 1.5;
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }
  }

  private drawGroundVeins(ctx: CanvasRenderingContext2D, sim: GameSim): void {
    const links: [number, number][] = [
      [0, 2], [0, 3], [0, 4],
      [1, 2], [1, 3], [1, 4],
    ];
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const [aIdx, bIdx] of links) {
      const ca = sim.cores[aIdx];
      const cb = sim.cores[bIdx];
      if (!ca || !cb) continue;
      const pa = worldToIso(ca.x, ca.y);
      const pb = worldToIso(cb.x, cb.y);
      const active = ca.owner !== "neutral" && cb.owner === ca.owner;
      const color = active ? LAND_THEMES[ca.owner as ActiveFaction].vein : "#3b4754";
      const pulse = 0.25 + 0.2 * Math.sin(sim.time * 3.4 + aIdx + bIdx);

      ctx.strokeStyle = color;
      ctx.globalAlpha = active ? 0.42 + pulse * 0.4 : 0.14;
      ctx.lineWidth = active ? 3.2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(pa.ix, pa.iy);
      ctx.lineTo(pb.ix, pb.iy);
      ctx.stroke();

      if (active) {
        // Flowing energy pulse along the vein
        const t = (sim.time * 0.35 + (bIdx * 0.31)) % 1;
        const px = pa.ix + (pb.ix - pa.ix) * t;
        const py = pa.iy + (pb.iy - pa.iy) * t;
        ctx.fillStyle = LAND_THEMES[ca.owner as ActiveFaction].accentBright;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.ellipse(px, py, 6, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawGroundLights(ctx: CanvasRenderingContext2D, sim: GameSim): void {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    // Unit forward headlight cones on terrain
    for (const u of sim.units) {
      const { ix, iy } = worldToIso(u.x, u.y);
      const dir = worldToIso(Math.cos(u.angle), Math.sin(u.angle));
      const screenAngle = Math.atan2(dir.iy, dir.ix);
      const len = u.tier === 3 ? 68 : u.tier === 2 ? 52 : 38;
      const theme = LAND_THEMES[u.faction];

      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(screenAngle);
      const grad = ctx.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, theme.glow);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.lineTo(len, -len * 0.28);
      ctx.lineTo(len, len * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Core & Wall ambient ground glow
    for (const c of sim.cores) {
      const { ix, iy } = worldToIso(c.x, c.y);
      const col = c.owner === "neutral" ? "rgba(180, 195, 210, 0.16)" : LAND_THEMES[c.owner].glow;
      const g = ctx.createRadialGradient(ix, iy, 6, ix, iy, 74);
      g.addColorStop(0, col);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.ellipse(ix, iy, 74, 38, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawCore(ctx: CanvasRenderingContext2D, c: CoreNode, time: number): void {
    const { ix, iy } = worldToIso(c.x, c.y);
    const theme = c.owner === "neutral" ? null : LAND_THEMES[c.owner];
    const accent = theme ? theme.accent : "#8da2b8";
    const bright = theme ? theme.accentBright : "#d8e5f2";
    const pulse = Math.sin(time * 3.8 + c.id) * 0.5 + 0.5;

    ctx.save();
    ctx.translate(ix, iy);

    // Shadow
    ctx.fillStyle = "rgba(4, 6, 9, 0.65)";
    ctx.beginPath();
    ctx.ellipse(4, 8, 44, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stepped angular stone/steel base
    this.drawIsoPrism(ctx, 38, 16, "#202630", "#141820", "#2f3845");
    ctx.translate(0, -10);
    this.drawIsoPrism(ctx, 25, 13, "#28303b", "#171c24", "#394454");

    // Glowing foundation veins
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.65 + pulse * 0.35;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 5);
      ctx.lineTo(Math.cos(a) * 34, Math.sin(a) * 17 + 10);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Bio-tech pulsing hive / crystal crown
    const floatY = -22 - pulse * 5;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, floatY - 16);
    ctx.lineTo(13, floatY);
    ctx.lineTo(0, floatY + 11);
    ctx.lineTo(-13, floatY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = bright;
    ctx.beginPath();
    ctx.moveTo(0, floatY - 11);
    ctx.lineTo(6, floatY - 1);
    ctx.lineTo(0, floatY + 5);
    ctx.lineTo(-6, floatY - 1);
    ctx.closePath();
    ctx.fill();

    // Capture progress ring
    if (c.captureProgress > 0.01 && c.captureFaction) {
      const capColor = LAND_THEMES[c.captureFaction].accentBright;
      ctx.strokeStyle = capColor;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 10, 52, 26, 0, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * c.captureProgress);
      ctx.stroke();
    }

    // Core label
    ctx.font = "700 10px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillText(c.name.toUpperCase(), 1, 31);
    ctx.fillStyle = bright;
    ctx.fillText(c.name.toUpperCase(), 0, 30);

    ctx.restore();
  }

  private drawWall(ctx: CanvasRenderingContext2D, w: WallFort, time: number): void {
    const { ix, iy } = worldToIso(w.x, w.y);
    const theme = LAND_THEMES[w.faction];
    const hpRatio = Math.max(0, w.hp / w.maxHp);
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);

    ctx.save();
    ctx.translate(ix, iy);

    // Massive shadow
    ctx.fillStyle = "rgba(4, 6, 9, 0.72)";
    ctx.beginPath();
    ctx.ellipse(6, 12, 74, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Stepped fortified bastion
    const topCol = w.flashTimer > 0 ? "#ffffff" : "#3a424d";
    this.drawIsoPrism(ctx, 64, 24, theme.baseMid, theme.baseDark, topCol);
    ctx.translate(0, -18);
    this.drawIsoPrism(ctx, 46, 22, "#2d3540", "#191e26", "#465160");

    // Twin armored pylons
    for (const px of [-28, 28]) {
      ctx.save();
      ctx.translate(px, -4);
      this.drawIsoPrism(ctx, 13, 30, "#353e4a", "#1b2029", "#546173");
      ctx.fillStyle = theme.accentBright;
      ctx.beginPath();
      ctx.arc(0, -28, 4.5 + pulse * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Central pulsing bio-tech geodesic barrier dome
    const domeGrad = ctx.createRadialGradient(0, -24, 3, 0, -20, 24);
    domeGrad.addColorStop(0, theme.accentBright);
    domeGrad.addColorStop(0.55, theme.accent);
    domeGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = domeGrad;
    ctx.globalAlpha = 0.55 + hpRatio * 0.45;
    ctx.beginPath();
    ctx.arc(0, -20, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Geodesic lattice lines
    ctx.strokeStyle = "#181d24";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -20, 15, 0, Math.PI * 2);
    ctx.moveTo(-15, -20);
    ctx.lineTo(15, -20);
    ctx.moveTo(0, -35);
    ctx.lineTo(0, -5);
    ctx.stroke();

    // Wall HP bar
    this.drawHpBar(ctx, 0, -54, 78, 7, hpRatio, theme.accent);

    ctx.restore();
  }

  private drawBuilding(ctx: CanvasRenderingContext2D, b: Building, time: number): void {
    const { ix, iy } = worldToIso(b.x, b.y);
    const theme = LAND_THEMES[b.faction];
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.5 + b.id);

    ctx.save();
    ctx.translate(ix, iy);
    if (b.buildAnim > 0) {
      const s = 1 - b.buildAnim * 0.25;
      ctx.scale(s, s);
    }

    if (b.selected) {
      ctx.strokeStyle = "#5be37d";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 4, b.radius * 1.15, b.radius * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ground shadow
    ctx.fillStyle = "rgba(4, 6, 9, 0.65)";
    ctx.beginPath();
    ctx.ellipse(4, 7, b.radius * 1.1, b.radius * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    const topFlash = b.flashTimer > 0 ? "#ffffff" : "#3b4554";

    if (b.kind === "relay") {
      // Forge Relay: stepped military bunker + bio-hive dome
      this.drawIsoPrism(ctx, 30, 14, theme.baseMid, theme.baseDark, topFlash);
      ctx.translate(0, -12);
      this.drawIsoPrism(ctx, 18, 12, "#2e3744", "#1b2029", "#465263");
      // Pulsing hive crown
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.ellipse(0, -12, 11 + pulse * 1.5, 8 + pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.accentBright;
      ctx.beginPath();
      ctx.ellipse(0, -14, 5, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.kind === "turret") {
      // Aegis Turret: heavy concrete base + rotating twin-rail gun
      this.drawIsoPrism(ctx, 22, 14, "#2c3440", "#171c24", topFlash);
      ctx.translate(0, -15);
      // Turret head
      ctx.fillStyle = theme.baseMid;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.stroke();

      const dir = worldToIso(Math.cos(b.turretAngle), Math.sin(b.turretAngle));
      const ang = Math.atan2(dir.iy, dir.ix);
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = "#5b697c";
      ctx.fillRect(2, -4, 18, 3);
      ctx.fillRect(2, 1, 18, 3);
      ctx.fillStyle = theme.accentBright;
      ctx.fillRect(15, -3.5, 5, 7);
      ctx.restore();
    } else {
      // Evo Conduit: stepped temple-spire + pulsing geodesic orb
      this.drawIsoPrism(ctx, 32, 12, theme.baseMid, theme.baseDark, topFlash);
      ctx.translate(0, -10);
      this.drawIsoPrism(ctx, 20, 18, "#262e39", "#141820", "#3d4858");
      // Glowing spire orb
      const orbY = -24 - pulse * 3;
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, orbY, 15, 7, time * 1.4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(0, orbY, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.accentBright;
      ctx.beginPath();
      ctx.arc(-2, orbY - 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (b.hp < b.maxHp || b.selected) {
      this.drawHpBar(ctx, 0, -34, 42, 4, b.hp / b.maxHp, theme.accent);
    }

    ctx.restore();
  }

  private drawUnit(ctx: CanvasRenderingContext2D, u: Unit, time: number): void {
    const { ix, iy } = worldToIso(u.x, u.y);
    const theme = LAND_THEMES[u.faction];
    const spec = UNIT_SPECS[u.faction][u.tier];
    const dir = worldToIso(Math.cos(u.angle), Math.sin(u.angle));
    const screenAngle = Math.atan2(dir.iy, dir.ix);
    const k = BALANCE.unitDrawScale;
    const R = spec.radius * k;

    ctx.save();
    ctx.translate(ix, iy);

    // Team-color ground plate: every unit stands on its land's color, readable at 1280x800
    ctx.fillStyle = theme.glow;
    ctx.beginPath();
    ctx.ellipse(0, 3, R * 1.25, R * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = u.faction === "fire" ? 2.2 : 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 3, R * 1.25, R * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (u.faction === "water") {
      // Water plate gets a second inner ring so team reads by shape as well as color
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 3, R * 0.95, R * 0.47, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Selection ring
    if (u.selected) {
      ctx.strokeStyle = "#5be37d";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 3, R * 1.5, R * 0.75, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Evolution glow halo
    if (u.evolveFlash > 0) {
      ctx.strokeStyle = theme.accentBright;
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.min(1, u.evolveFlash);
      ctx.beginPath();
      ctx.ellipse(0, 2, R * 1.9, R * 0.95, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Ground contact shadow
    ctx.fillStyle = "rgba(4, 6, 9, 0.62)";
    ctx.beginPath();
    ctx.ellipse(2, 5, R * 0.92, R * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    // Distinct silhouette per land and tier (local units ~ old sprite size, scaled by k)
    ctx.save();
    ctx.translate(0, -4);
    ctx.rotate(screenAngle);
    ctx.scale(k, k);

    const hull = u.flashTimer > 0 ? "#ffffff" : theme.baseMid;
    const dark = theme.baseDark;
    const outline = "#0b0d11";
    const poly = (pts: number[], fill: string, stroke = outline, lw = 1.4) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
      ctx.closePath();
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    };

    if (u.faction === "fire") {
      if (u.tier === 1) {
        // Emberling: small dart with a forked flame tail
        const flick = Math.sin(time * 14 + u.id) * 1.6;
        poly([-8, -3, -16, -7 + flick, -12, 0, -16, 7 - flick, -8, 3], theme.accent, "", 0);
        poly([14, 0, -2, -8, -8, -5, -8, 5, -2, 8], dark);
        poly([11, 0, -2, -5, -6, -3, -6, 3, -2, 5], hull, theme.accent, 1.1);
        ctx.fillStyle = theme.accentBright;
        ctx.fillRect(-5, -1.5, 5, 3);
      } else if (u.tier === 2) {
        // Cinderhound: low four-legged hound, head and snout forward, twin furnace vents on the back
        ctx.fillStyle = dark;
        for (const [lx, ly] of [[-11, -11], [-11, 7], [5, -12], [5, 8]]) ctx.fillRect(lx, ly, 6, 4);
        poly([-15, -7, 8, -8, 13, -4, 13, 4, 8, 8, -15, 7], hull);
        poly([12, -4, 20, -2.5, 20, 2.5, 12, 4], hull); // head
        poly([20, -1.5, 24, 0, 20, 1.5], theme.accentBright, "", 0); // snout
        ctx.fillStyle = theme.accent;
        ctx.fillRect(-10, -5, 12, 2.6);
        ctx.fillRect(-10, 2.4, 12, 2.6);
        ctx.fillStyle = theme.accentBright;
        ctx.fillRect(14, -3.6, 2, 1.6);
        ctx.fillRect(14, 2, 2, 1.6);
        // tail flame
        poly([-15, -3, -22, 0, -15, 3], theme.accent, "", 0);
      } else {
        // Pyre Titan: tall siege strider, wide spiked pauldrons, horned crown, heavy cannon
        const bob = Math.sin(time * 7 + u.id) * 1.4;
        ctx.translate(0, bob);
        ctx.fillStyle = dark;
        ctx.fillRect(-14, -20, 9, 7);
        ctx.fillRect(-14, 13, 9, 7);
        poly([-12, -20, -4, -23, 4, -19, 6, -12, -16, -12], dark); // left pauldron spike
        poly([-12, 20, -4, 23, 4, 19, 6, 12, -16, 12], dark); // right pauldron spike
        poly([16, 0, 8, -13, -12, -14, -18, 0, -12, 14, 8, 13], hull, theme.accent, 1.8);
        poly([2, -6, -4, -9, -10, -6, -10, 6, -4, 9, 2, 6], theme.accent, "", 0);
        ctx.fillStyle = theme.accentBright;
        ctx.beginPath();
        ctx.arc(-4, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
        // horns
        poly([8, -9, 15, -16, 11, -7], theme.accentBright, "", 0);
        poly([8, 9, 15, 16, 11, 7], theme.accentBright, "", 0);
        ctx.fillStyle = "#485363";
        ctx.fillRect(8, -5.5, 20, 11);
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.3;
        ctx.strokeRect(8, -5.5, 20, 11);
        ctx.fillStyle = theme.accentBright;
        ctx.fillRect(24, -3.5, 5, 7);
      }
    } else {
      if (u.tier === 1) {
        // Tideborn: round droplet skimmer with side fins
        poly([-2, -12, -8, -8, -8, 8, -2, 12], dark);
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.ellipse(-1, 0, 12, 9.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.3;
        ctx.stroke();
        ctx.fillStyle = hull;
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.quadraticCurveTo(6, -8, -6, -6);
        ctx.quadraticCurveTo(-11, 0, -6, 6);
        ctx.quadraticCurveTo(6, 8, 15, 0);
        ctx.fill();
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = theme.accentBright;
        ctx.beginPath();
        ctx.arc(1, 0, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (u.tier === 2) {
        // Riptide Lancer: long narrow lance hull, swept fins, single long lance
        poly([-16, -5, -6, -15, 2, -6], dark);
        poly([-16, 5, -6, 15, 2, 6], dark);
        poly([20, 0, 6, -6, -14, -5, -18, 0, -14, 5, 6, 6], hull, theme.accent, 1.2);
        ctx.fillStyle = "#79a8c4";
        ctx.fillRect(8, -1.4, 22, 2.8);
        poly([30, 0, 36, 0, 30, 0], theme.accentBright, "", 0);
        ctx.fillStyle = theme.accentBright;
        ctx.beginPath();
        ctx.moveTo(36, 0);
        ctx.lineTo(29, -2.6);
        ctx.lineTo(29, 2.6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = theme.accent;
        ctx.fillRect(-12, -3, 6, 6);
      } else {
        // Abyssal Leviathan: broad whale-like dreadnought, tail fluke, dorsal fins, cryo maw
        poly([-18, 0, -27, -13, -22, 0, -27, 13], dark); // tail fluke
        poly([-6, -14, -12, -24, 2, -15], dark);
        poly([-6, 14, -12, 24, 2, 15], dark);
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.ellipse(-2, 0, 22, 17, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hull;
        ctx.beginPath();
        ctx.moveTo(24, 0);
        ctx.quadraticCurveTo(16, -15, -4, -14);
        ctx.quadraticCurveTo(-20, -10, -20, 0);
        ctx.quadraticCurveTo(-20, 10, -4, 14);
        ctx.quadraticCurveTo(16, 15, 24, 0);
        ctx.fill();
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = theme.accentBright;
        ctx.beginPath();
        ctx.arc(-3, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        // cryo maw ridges
        ctx.strokeStyle = "#bdf7ff";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(12, -8);
        ctx.lineTo(19, -3);
        ctx.moveTo(12, 8);
        ctx.lineTo(19, 3);
        ctx.stroke();
      }
    }

    ctx.restore();

    // Slow frost indicator
    if (u.slowTimer > 0) {
      ctx.strokeStyle = "#7af2ff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, 2, R * 0.95, R * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Health bar + tier pips (always shown so tier reads at a glance)
    {
      const bw = u.tier === 3 ? 44 : u.tier === 2 ? 34 : 26;
      const by = -R - 14;
      this.drawHpBar(ctx, 0, by, bw, 4, u.hp / u.maxHp, theme.accent);
      for (let p = 0; p < u.tier; p++) {
        ctx.fillStyle = theme.accentBright;
        ctx.fillRect(-((u.tier - 1) * 5) / 2 + p * 5 - 1.6, by - 6, 3.2, 3.2);
      }
    }

    ctx.restore();
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, sim: GameSim): void {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of sim.projectiles) {
      const theme = LAND_THEMES[p.faction];
      const cur = worldToIso(p.x, p.y);
      const prevT = Math.max(0, p.progress - 0.18);
      const px = p.startX + (p.targetX - p.startX) * prevT;
      const py = p.startY + (p.targetY - p.startY) * prevT;
      const prev = worldToIso(px, py);
      const arcZ = Math.sin(p.progress * Math.PI) * (p.tier === 3 ? 32 : p.tier === 2 ? 20 : 12);

      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = p.tier === 3 ? 4.5 : p.tier === 2 ? 3 : 2.2;
      ctx.beginPath();
      ctx.moveTo(prev.ix, prev.iy - arcZ * 0.7);
      ctx.lineTo(cur.ix, cur.iy - arcZ);
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cur.ix, cur.iy - arcZ, p.tier === 3 ? 4 : 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, sim: GameSim): void {
    for (const p of sim.particles) {
      const { ix, iy } = worldToIso(p.x, p.y);
      const alpha = Math.max(0, p.life / p.maxLife);

      if (p.kind === "smoke") {
        ctx.save();
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha * 0.62;
        const r = p.size * (1.5 - alpha * 0.5);
        ctx.beginPath();
        ctx.arc(ix, iy - p.z, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === "mist") {
        ctx.save();
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha * 0.45;
        ctx.beginPath();
        ctx.arc(ix, iy - p.z, p.size * 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (p.kind === "ring") {
        const t = 1 - alpha;
        const r = p.size * (0.25 + t * 0.95);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = alpha * 0.85;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(ix, iy, r, r * 0.5, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === "pillar") {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const w = p.size * (0.45 + alpha * 0.65);
        const grad = ctx.createLinearGradient(ix, iy, ix, iy - 210);
        grad.addColorStop(0, p.color);
        grad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = grad;
        ctx.globalAlpha = alpha * 0.8;
        ctx.fillRect(ix - w * 0.5, iy - 210, w, 210);
        ctx.restore();
      } else {
        // Chunky sparks & embers
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.fillRect(ix - p.size * 0.5, iy - p.z - p.size * 0.5, p.size, p.size);
        ctx.restore();
      }
    }
  }

  private drawBuildGhost(
    ctx: CanvasRenderingContext2D,
    sim: GameSim,
    kind: BuildingKind,
    wx: number,
    wy: number
  ): void {
    const valid = sim.canPlaceBuilding(sim.playerFaction, kind, wx, wy);
    const spec = BUILDING_SPECS[kind];
    const { ix, iy } = worldToIso(wx, wy);

    ctx.save();
    ctx.translate(ix, iy);
    ctx.fillStyle = valid ? "rgba(91, 227, 125, 0.22)" : "rgba(255, 70, 70, 0.25)";
    ctx.strokeStyle = valid ? "#5be37d" : "#ff5252";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, spec.radius * 1.1, spec.radius * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = "700 11px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = valid ? "#b4ffca" : "#ffaaaa";
    ctx.fillText(spec.name.toUpperCase(), 0, -18);
    ctx.restore();
  }

  private drawIsoPrism(
    ctx: CanvasRenderingContext2D,
    r: number,
    h: number,
    leftCol: string,
    rightCol: string,
    topCol: string
  ): void {
    const rx = r;
    const ry = r * 0.5;

    // Left face
    ctx.fillStyle = leftCol;
    ctx.beginPath();
    ctx.moveTo(-rx, 0);
    ctx.lineTo(0, ry);
    ctx.lineTo(0, ry - h);
    ctx.lineTo(-rx, -h);
    ctx.closePath();
    ctx.fill();

    // Right face
    ctx.fillStyle = rightCol;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(rx, 0);
    ctx.lineTo(rx, -h);
    ctx.lineTo(0, ry - h);
    ctx.closePath();
    ctx.fill();

    // Top face
    ctx.fillStyle = topCol;
    ctx.beginPath();
    ctx.moveTo(0, -ry - h);
    ctx.lineTo(rx, -h);
    ctx.lineTo(0, ry - h);
    ctx.lineTo(-rx, -h);
    ctx.closePath();
    ctx.fill();
  }

  private drawHpBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    ratio: number,
    color: string
  ): void {
    const r = Math.max(0, Math.min(1, ratio));
    ctx.fillStyle = "rgba(0, 0, 0, 0.78)";
    ctx.fillRect(x - w * 0.5 - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = color;
    ctx.fillRect(x - w * 0.5, y, w * r, h);
  }

  public renderMinimap(
    mctx: CanvasRenderingContext2D,
    sim: GameSim,
    cam: Camera,
    viewW: number,
    viewH: number
  ): void {
    const mw = mctx.canvas.width;
    const mh = mctx.canvas.height;
    mctx.clearRect(0, 0, mw, mh);

    // Diamond map silhouette
    const toMini = (wx: number, wy: number) => {
      const { ix, iy } = worldToIso(wx, wy);
      const minIx = -WORLD_SIZE * ISO_X;
      const maxIx = WORLD_SIZE * ISO_X;
      const maxIy = WORLD_SIZE * 2 * ISO_Y;
      return {
        x: ((ix - minIx) / (maxIx - minIx)) * (mw - 14) + 7,
        y: (iy / maxIy) * (mh - 12) + 6,
      };
    };

    const p0 = toMini(0, 0);
    const p1 = toMini(WORLD_SIZE, 0);
    const p2 = toMini(WORLD_SIZE, WORLD_SIZE);
    const p3 = toMini(0, WORLD_SIZE);

    mctx.fillStyle = "#12171f";
    mctx.strokeStyle = "#394657";
    mctx.lineWidth = 1.2;
    mctx.beginPath();
    mctx.moveTo(p0.x, p0.y);
    mctx.lineTo(p1.x, p1.y);
    mctx.lineTo(p2.x, p2.y);
    mctx.lineTo(p3.x, p3.y);
    mctx.closePath();
    mctx.fill();
    mctx.stroke();

    // Cores
    for (const c of sim.cores) {
      const p = toMini(c.x, c.y);
      mctx.fillStyle = c.owner === "neutral" ? "#98a9bc" : LAND_THEMES[c.owner].accentBright;
      mctx.beginPath();
      mctx.arc(p.x, p.y, c.isHome ? 4 : 3.5, 0, Math.PI * 2);
      mctx.fill();
    }

    // Walls
    for (const w of Object.values(sim.walls)) {
      const p = toMini(w.x, w.y);
      mctx.fillStyle = LAND_THEMES[w.faction].accent;
      mctx.fillRect(p.x - 4, p.y - 4, 8, 8);
    }

    // Buildings
    for (const b of sim.buildings) {
      const p = toMini(b.x, b.y);
      mctx.fillStyle = LAND_THEMES[b.faction].accent;
      mctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }

    // Units
    for (const u of sim.units) {
      const p = toMini(u.x, u.y);
      mctx.fillStyle = LAND_THEMES[u.faction].accentBright;
      mctx.fillRect(p.x - 1.5, p.y - 1.5, u.tier >= 2 ? 3.5 : 2.5, u.tier >= 2 ? 3.5 : 2.5);
    }

    // Camera viewport box
    const minIx = -WORLD_SIZE * ISO_X;
    const maxIx = WORLD_SIZE * ISO_X;
    const maxIy = WORLD_SIZE * 2 * ISO_Y;
    const halfW = (viewW * 0.5) / cam.zoom;
    const halfH = (viewH * 0.5) / cam.zoom;
    const x1 = ((cam.x - halfW - minIx) / (maxIx - minIx)) * (mw - 14) + 7;
    const y1 = ((cam.y - halfH) / maxIy) * (mh - 12) + 6;
    const rw = ((halfW * 2) / (maxIx - minIx)) * (mw - 14);
    const rh = ((halfH * 2) / maxIy) * (mh - 12);

    mctx.strokeStyle = "#ffffff";
    mctx.lineWidth = 1;
    mctx.strokeRect(x1, y1, rw, rh);
  }
}
