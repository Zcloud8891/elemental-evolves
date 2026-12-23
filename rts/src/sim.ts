import { sound } from "./audio";
import { applyBalance, BALANCE } from "./balance";
import { WORLD_SIZE } from "./iso";
import {
  ActiveFaction,
  BUILDING_SPECS,
  Building,
  BuildingKind,
  CommandPulse,
  CoreNode,
  EVO_THRESHOLDS,
  FactionState,
  FloatingText,
  LAND_THEMES,
  Particle,
  Projectile,
  Tier,
  UNIT_SPECS,
  Unit,
  WallFort,
} from "./types";

const MAX_PARTICLES = 520;

export interface ScorchMark {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

export interface EvolutionEvent {
  time: number;
  x: number;
  y: number;
  faction: ActiveFaction;
  tier: Tier;
  name: string;
}

applyBalance();

export class GameSim {
  public time = 0;
  public paused = false;
  public winner: ActiveFaction | null = null;
  public shakeEnabled = true;
  public cameraShakeRequest = 0;
  public bannerText = "";
  public bannerTimer = 0;

  public playerFaction: ActiveFaction = "fire";
  public autoplay = false;

  public units: Unit[] = [];
  public buildings: Building[] = [];
  public cores: CoreNode[] = [];
  public walls: Record<ActiveFaction, WallFort>;
  public projectiles: Projectile[] = [];
  public particles: Particle[] = [];
  public texts: FloatingText[] = [];
  public pulses: CommandPulse[] = [];
  public scorches: ScorchMark[] = [];

  public factions: Record<ActiveFaction, FactionState>;
  public lastEvolution: EvolutionEvent | null = null;

  private nextId = 1;
  private aiTimer = 1.2;
  private autoTimer = 0.8;
  private wallWarnCooldown = 0;

  constructor(autoplay = false) {
    this.autoplay = autoplay;
    this.factions = {
      fire: this.makeFactionState(),
      water: this.makeFactionState(),
    };
    this.walls = {
      fire: {
        id: this.allocId(),
        faction: "fire",
        x: 325,
        y: 1475,
        hp: BALANCE.wallMaxHp,
        maxHp: BALANCE.wallMaxHp,
        radius: 64,
        flashTimer: 0,
      },
      water: {
        id: this.allocId(),
        faction: "water",
        x: 1475,
        y: 325,
        hp: BALANCE.wallMaxHp,
        maxHp: BALANCE.wallMaxHp,
        radius: 64,
        flashTimer: 0,
      },
    };
    this.reset();
  }

  private allocId(): number {
    return this.nextId++;
  }

  private makeFactionState(): FactionState {
    return {
      essence: 185,
      kills: 0,
      evoPoints: 0,
      tier: 1,
      unitsTrained: 0,
      evolutions: 0,
      buildingsBuilt: 0,
      coresClaimed: 1,
    };
  }

  public reset(): void {
    this.time = 0;
    this.paused = false;
    this.winner = null;
    this.cameraShakeRequest = 0;
    this.bannerText = "";
    this.bannerTimer = 0;
    this.lastEvolution = null;
    this.units = [];
    this.buildings = [];
    this.projectiles = [];
    this.particles = [];
    this.texts = [];
    this.pulses = [];
    this.scorches = [];
    this.aiTimer = 1.0;
    this.autoTimer = 0.6;
    this.wallWarnCooldown = 0;

    this.factions = {
      fire: this.makeFactionState(),
      water: this.makeFactionState(),
    };

    this.walls = {
      fire: {
        id: this.allocId(),
        faction: "fire",
        x: 325,
        y: 1475,
        hp: BALANCE.wallMaxHp,
        maxHp: BALANCE.wallMaxHp,
        radius: 64,
        flashTimer: 0,
      },
      water: {
        id: this.allocId(),
        faction: "water",
        x: 1475,
        y: 325,
        hp: BALANCE.wallMaxHp,
        maxHp: BALANCE.wallMaxHp,
        radius: 64,
        flashTimer: 0,
      },
    };

    this.cores = [
      {
        id: this.allocId(),
        name: "Fire Hearth",
        x: 205,
        y: 1595,
        owner: "fire",
        captureFaction: null,
        captureProgress: 0,
        spawnTimer: 2.2,
        isHome: true,
      },
      {
        id: this.allocId(),
        name: "Water Well",
        x: 1595,
        y: 205,
        owner: "water",
        captureFaction: null,
        captureProgress: 0,
        spawnTimer: 2.6,
        isHome: true,
      },
      {
        id: this.allocId(),
        name: "Center Spire",
        x: 900,
        y: 900,
        owner: "neutral",
        captureFaction: null,
        captureProgress: 0,
        spawnTimer: 5.5,
        isHome: false,
      },
      {
        id: this.allocId(),
        name: "North Ridge",
        x: 500,
        y: 500,
        owner: "neutral",
        captureFaction: null,
        captureProgress: 0,
        spawnTimer: 5.5,
        isHome: false,
      },
      {
        id: this.allocId(),
        name: "South Basin",
        x: 1300,
        y: 1300,
        owner: "neutral",
        captureFaction: null,
        captureProgress: 0,
        spawnTimer: 5.5,
        isHome: false,
      },
    ];

    this.placeBuildingDirect("fire", "turret", 410, 1390);
    this.placeBuildingDirect("water", "turret", 1390, 410);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const fu = this.spawnUnit("fire", 1, 455 + Math.cos(a) * 44, 1345 + Math.sin(a) * 44);
      if (fu && i < 4) fu.selected = true;
      this.spawnUnit("water", 1, 1345 + Math.cos(a) * 44, 455 + Math.sin(a) * 44);
    }

    this.showBanner("SECTOR ACTIVE · CLAIM CORES & BREAK THE WATER WALL");
  }

  public showBanner(msg: string, dur = 3.2): void {
    this.bannerText = msg;
    this.bannerTimer = dur;
  }

  public countUnits(faction: ActiveFaction): number {
    let n = 0;
    for (const u of this.units) if (u.faction === faction) n++;
    return n;
  }

  public countCores(faction: ActiveFaction): number {
    let n = 0;
    for (const c of this.cores) if (c.owner === faction) n++;
    return n;
  }

  public countBuildings(faction: ActiveFaction, kind: BuildingKind): number {
    let n = 0;
    for (const b of this.buildings) if (b.faction === faction && b.kind === kind) n++;
    return n;
  }

  public spawnUnit(faction: ActiveFaction, tier: Tier, x: number, y: number): Unit | null {
    if (this.countUnits(faction) >= BALANCE.maxArmy) return null;
    const spec = UNIT_SPECS[faction][tier];
    const enemyWall = this.walls[faction === "fire" ? "water" : "fire"];
    const angle = Math.atan2(enemyWall.y - y, enemyWall.x - x);
    const u: Unit = {
      id: this.allocId(),
      faction,
      tier,
      x: Math.max(70, Math.min(WORLD_SIZE - 70, x)),
      y: Math.max(70, Math.min(WORLD_SIZE - 70, y)),
      vx: 0,
      vy: 0,
      angle,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      kills: 0,
      cooldown: Math.random() * 0.3,
      slowTimer: 0,
      flashTimer: 0,
      evolveFlash: 0,
      order: "idle",
      targetX: x,
      targetY: y,
      targetId: null,
      selected: false,
      group: null,
    };
    this.units.push(u);
    return u;
  }

  public canPlaceBuilding(faction: ActiveFaction, kind: BuildingKind, x: number, y: number): boolean {
    if (x < 100 || x > WORLD_SIZE - 100 || y < 100 || y > WORLD_SIZE - 100) return false;
    const spec = BUILDING_SPECS[kind];
    if (this.factions[faction].essence < spec.cost) return false;

    let nearOwned = false;
    const ownWall = this.walls[faction];
    if (Math.hypot(x - ownWall.x, y - ownWall.y) < 360) nearOwned = true;
    for (const c of this.cores) {
      if (c.owner === faction && Math.hypot(x - c.x, y - c.y) < 340) {
        nearOwned = true;
        break;
      }
    }
    if (!nearOwned) return false;

    for (const c of this.cores) {
      if (Math.hypot(x - c.x, y - c.y) < spec.radius + 54) return false;
    }
    for (const w of Object.values(this.walls)) {
      if (Math.hypot(x - w.x, y - w.y) < spec.radius + w.radius + 22) return false;
    }
    for (const b of this.buildings) {
      if (Math.hypot(x - b.x, y - b.y) < spec.radius + b.radius + 20) return false;
    }
    return true;
  }

  public placeBuilding(faction: ActiveFaction, kind: BuildingKind, x: number, y: number): boolean {
    if (!this.canPlaceBuilding(faction, kind, x, y)) return false;
    const spec = BUILDING_SPECS[kind];
    this.factions[faction].essence -= spec.cost;
    this.factions[faction].buildingsBuilt++;
    this.placeBuildingDirect(faction, kind, x, y);
    if (faction === this.playerFaction) {
      sound.playBuild();
      this.spawnRing(x, y, LAND_THEMES[faction].accent, 42);
      this.addText(x, y - 16, spec.name.toUpperCase() + " ONLINE", LAND_THEMES[faction].accentBright);
    }
    return true;
  }

  private placeBuildingDirect(faction: ActiveFaction, kind: BuildingKind, x: number, y: number): Building {
    const spec = BUILDING_SPECS[kind];
    const b: Building = {
      id: this.allocId(),
      faction,
      kind,
      x,
      y,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      radius: spec.radius,
      cooldown: 0.4,
      turretAngle: faction === "fire" ? -Math.PI * 0.25 : Math.PI * 0.75,
      flashTimer: 0,
      buildAnim: 1,
      selected: false,
    };
    this.buildings.push(b);
    return b;
  }

  public trainUnit(faction: ActiveFaction, tier: Tier): boolean {
    const fs = this.factions[faction];
    if (tier > fs.tier) return false;
    const spec = UNIT_SPECS[faction][tier];
    if (fs.essence < spec.cost) return false;
    if (this.countUnits(faction) >= BALANCE.maxArmy) return false;

    let sx = faction === "fire" ? 430 : 1370;
    let sy = faction === "fire" ? 1370 : 430;
    const relays = this.buildings.filter((b) => b.faction === faction && b.kind === "relay");
    if (relays.length > 0) {
      const r = relays[relays.length - 1];
      sx = r.x + (faction === "fire" ? 36 : -36);
      sy = r.y + (faction === "fire" ? -36 : 36);
    }

    const jitter = (Math.random() - 0.5) * 44;
    const u = this.spawnUnit(faction, tier, sx + jitter, sy - jitter);
    if (!u) return false;

    fs.essence -= spec.cost;
    fs.unitsTrained++;
    u.order = "attackMove";
    u.targetX = sx + (faction === "fire" ? 110 : -110);
    u.targetY = sy + (faction === "fire" ? -110 : 110);
    this.spawnRing(u.x, u.y, LAND_THEMES[faction].accent, 24);
    if (faction === this.playerFaction) sound.playBuild();
    return true;
  }

  public issueCommand(
    units: Unit[],
    order: "move" | "attackMove" | "attack",
    tx: number,
    ty: number,
    targetId: number | null = null
  ): void {
    if (units.length === 0) return;
    const cols = Math.ceil(Math.sqrt(units.length));
    const spacing = 30;
    units.forEach((u, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const ox = (col - (cols - 1) * 0.5) * spacing;
      const oy = (row - (Math.ceil(units.length / cols) - 1) * 0.5) * spacing;
      u.order = order;
      u.targetX = Math.max(60, Math.min(WORLD_SIZE - 60, tx + ox));
      u.targetY = Math.max(60, Math.min(WORLD_SIZE - 60, ty + oy));
      u.targetId = targetId;
    });
    const pulseColor = order === "attack" || order === "attackMove" ? "#ff5a1f" : "#5be37d";
    this.pulses.push({ x: tx, y: ty, color: pulseColor, life: 0.65, maxLife: 0.65 });
  }

  public marchAllPlayer(): void {
    const enemyWall = this.walls[this.playerFaction === "fire" ? "water" : "fire"];
    const mine = this.units.filter((u) => u.faction === this.playerFaction);
    this.issueCommand(mine, "attackMove", enemyWall.x, enemyWall.y, enemyWall.id);
    this.showBanner("ALL SQUADS MARCHING ON WATER WALL", 2.0);
  }

  public step(dt: number): void {
    if (this.paused || this.winner) return;
    this.time += dt;
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    if (this.wallWarnCooldown > 0) this.wallWarnCooldown -= dt;

    for (const f of ["fire", "water"] as ActiveFaction[]) {
      const ownedNeutral = this.cores.filter((c) => !c.isHome && c.owner === f).length;
      const conduits = this.countBuildings(f, "conduit");
      const rate = BALANCE.income.base + ownedNeutral * BALANCE.income.perNeutralCore + conduits * BALANCE.income.perConduit;
      this.factions[f].essence += rate * dt;
      this.factions[f].coresClaimed = this.countCores(f);
    }

    this.updateCores(dt);
    this.updateBuildings(dt);
    this.updateUnits(dt);
    this.updateProjectiles(dt);
    this.updateVfx(dt);

    this.aiTimer -= dt;
    if (this.aiTimer <= 0) {
      this.aiTimer = BALANCE.ai.water.tick;
      this.runCommanderAI("water");
    }
    if (this.autoplay) {
      this.autoTimer -= dt;
      if (this.autoTimer <= 0) {
        this.autoTimer = BALANCE.ai.fire.tick;
        this.runCommanderAI("fire");
      }
    }
  }

  private updateCores(dt: number): void {
    for (const c of this.cores) {
      if (!c.isHome) {
        let fireNear = 0;
        let waterNear = 0;
        for (const u of this.units) {
          const d = Math.hypot(u.x - c.x, u.y - c.y);
          if (d < 130) {
            if (u.faction === "fire") fireNear++;
            else waterNear++;
          }
        }
        const claimant: ActiveFaction | null =
          fireNear > 0 && waterNear === 0
            ? "fire"
            : waterNear > 0 && fireNear === 0
            ? "water"
            : null;

        if (claimant && claimant !== c.owner) {
          if (c.captureFaction !== claimant) {
            c.captureFaction = claimant;
            c.captureProgress = 0;
          }
          const power = claimant === "fire" ? fireNear : waterNear;
          c.captureProgress += dt * (0.24 + Math.min(power, 5) * 0.045);
          if (c.captureProgress >= 1) {
            c.owner = claimant;
            c.captureFaction = null;
            c.captureProgress = 0;
            c.spawnTimer = 2.0;
            const theme = LAND_THEMES[claimant];
            this.spawnRing(c.x, c.y, theme.accent, 84);
            this.addText(c.x, c.y - 24, c.name.toUpperCase() + " CLAIMED", theme.accentBright);
            if (claimant === this.playerFaction) {
              sound.playEvolve();
              this.showBanner(c.name.toUpperCase() + " CLAIMED · +ESSENCE & AUTO-SPAWN", 2.6);
            }
          }
        } else if (!claimant) {
          c.captureProgress = Math.max(0, c.captureProgress - dt * 0.15);
          if (c.captureProgress === 0) c.captureFaction = null;
        }
      }

      if (c.owner !== "neutral") {
        const relays = this.countBuildings(c.owner, "relay");
        const speedMult = 1 + relays * BALANCE.coreSpawn.relayBonus;
        c.spawnTimer -= dt * speedMult;
        if (c.spawnTimer <= 0) {
          c.spawnTimer = c.isHome ? BALANCE.coreSpawn.home : BALANCE.coreSpawn.claimed;
          const factionTier = this.factions[c.owner].tier;
          const roll = Math.random();
          const spawnTier: Tier =
            factionTier === 3 ? (roll < 0.4 ? 3 : roll < 0.8 ? 2 : 1) :
            factionTier === 2 ? (roll < 0.55 ? 2 : 1) : 1;

          const dir = c.owner === "fire" ? 1 : -1;
          const ox = dir * 56 + (Math.random() - 0.5) * 32;
          const oy = -dir * 56 + (Math.random() - 0.5) * 32;
          const u = this.spawnUnit(c.owner, spawnTier, c.x + ox, c.y + oy);
          if (u) {
            u.order = "attackMove";
            const enemyWall = this.walls[c.owner === "fire" ? "water" : "fire"];
            if (c.isHome) {
              u.targetX = c.x + dir * 270;
              u.targetY = c.y - dir * 270;
            } else if (this.time < BALANCE.claimedCoreMarchAfter) {
              u.targetX = c.x + dir * 120;
              u.targetY = c.y - dir * 120;
            } else {
              u.targetX = enemyWall.x;
              u.targetY = enemyWall.y;
            }
            this.spawnRing(u.x, u.y, LAND_THEMES[c.owner].accent, 22);
          }
        }
      }
    }
  }

  private updateBuildings(dt: number): void {
    for (const b of this.buildings) {
      if (b.flashTimer > 0) b.flashTimer = Math.max(0, b.flashTimer - dt);
      if (b.buildAnim > 0) b.buildAnim = Math.max(0, b.buildAnim - dt * 2.2);

      if (b.kind === "turret") {
        b.cooldown -= dt;
        const target = this.findNearestEnemyUnit(b.faction, b.x, b.y, 265);
        if (target) {
          b.turretAngle = Math.atan2(target.y - b.y, target.x - b.x);
          if (b.cooldown <= 0) {
            b.cooldown = 0.72;
            this.fireProjectile(
              b.faction,
              2,
              b.x,
              b.y,
              target.x,
              target.y,
              24,
              24,
              b.faction === "water" ? 0.72 : 1,
              b.faction === "water" ? 18 : 0
            );
          }
        }
      }
    }
  }

  private updateUnits(dt: number): void {
    const aggroRange = 235;

    for (const u of this.units) {
      if (u.flashTimer > 0) u.flashTimer = Math.max(0, u.flashTimer - dt);
      if (u.evolveFlash > 0) u.evolveFlash = Math.max(0, u.evolveFlash - dt);
      if (u.slowTimer > 0) u.slowTimer = Math.max(0, u.slowTimer - dt);
      if (u.cooldown > 0) u.cooldown -= dt;

      const spec = UNIT_SPECS[u.faction][u.tier];
      const enemyFaction: ActiveFaction = u.faction === "fire" ? "water" : "fire";

      let combatTarget: { id: number; x: number; y: number; radius: number } | null = null;
      if (u.order !== "move") {
        if (u.targetId !== null) {
          combatTarget = this.findEntityById(u.targetId, enemyFaction);
        }
        if (!combatTarget) {
          const nearU = this.findNearestEnemyUnit(u.faction, u.x, u.y, Math.max(aggroRange, spec.range + 40));
          if (nearU) {
            combatTarget = { id: nearU.id, x: nearU.x, y: nearU.y, radius: UNIT_SPECS[nearU.faction][nearU.tier].radius };
          } else {
            const nearB = this.findNearestEnemyBuilding(u.faction, u.x, u.y, Math.max(aggroRange, spec.range + 50));
            if (nearB) {
              combatTarget = { id: nearB.id, x: nearB.x, y: nearB.y, radius: nearB.radius };
            } else {
              const ew = this.walls[enemyFaction];
              if (Math.hypot(ew.x - u.x, ew.y - u.y) < Math.max(aggroRange + 70, spec.range + ew.radius + 45)) {
                combatTarget = { id: ew.id, x: ew.x, y: ew.y, radius: ew.radius };
              }
            }
          }
        }
      }

      let moveX = u.targetX;
      let moveY = u.targetY;
      let shouldMove = u.order === "move" || u.order === "attackMove" || u.order === "attack";

      if (combatTarget) {
        const dist = Math.hypot(combatTarget.x - u.x, combatTarget.y - u.y) - combatTarget.radius;
        u.angle = Math.atan2(combatTarget.y - u.y, combatTarget.x - u.x);
        if (dist <= spec.range) {
          shouldMove = false;
          if (u.cooldown <= 0) {
            u.cooldown = spec.fireRate;
            this.fireProjectile(
              u.faction,
              u.tier,
              u.x + Math.cos(u.angle) * spec.radius,
              u.y + Math.sin(u.angle) * spec.radius,
              combatTarget.x,
              combatTarget.y,
              spec.damage,
              spec.splashRadius,
              spec.slowFactor,
              spec.shoveForce
            );
            if (u.faction === this.playerFaction && Math.random() < 0.35) {
              sound.playShot(u.tier);
            }
          }
        } else {
          moveX = combatTarget.x;
          moveY = combatTarget.y;
          shouldMove = true;
        }
      }

      let dvx = 0;
      let dvy = 0;
      if (shouldMove) {
        const dx = moveX - u.x;
        const dy = moveY - u.y;
        const d = Math.hypot(dx, dy);
        if (d > 10) {
          const spd = spec.speed * (u.slowTimer > 0 ? 0.58 : 1);
          dvx = (dx / d) * spd;
          dvy = (dy / d) * spd;
          if (!combatTarget) u.angle = Math.atan2(dy, dx);
        } else if (u.order === "move" || u.order === "attackMove") {
          u.order = "idle";
        }
      }

      for (const other of this.units) {
        if (other.id === u.id) continue;
        const dx = u.x - other.x;
        const dy = u.y - other.y;
        const minDist = spec.radius + UNIT_SPECS[other.faction][other.tier].radius + 3;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < minDist * minDist) {
          const d = Math.sqrt(d2);
          const push = ((minDist - d) / minDist) * 95;
          dvx += (dx / d) * push;
          dvy += (dy / d) * push;
        }
      }

      for (const w of Object.values(this.walls)) {
        const dx = u.x - w.x;
        const dy = u.y - w.y;
        const minD = w.radius + spec.radius + 4;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < minD) {
          dvx += (dx / d) * 140;
          dvy += (dy / d) * 140;
        }
      }
      for (const b of this.buildings) {
        const dx = u.x - b.x;
        const dy = u.y - b.y;
        const minD = b.radius + spec.radius + 3;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < minD) {
          dvx += (dx / d) * 120;
          dvy += (dy / d) * 120;
        }
      }

      u.vx = u.vx * 0.72 + dvx * 0.28;
      u.vy = u.vy * 0.72 + dvy * 0.28;
      u.x = Math.max(65, Math.min(WORLD_SIZE - 65, u.x + u.vx * dt));
      u.y = Math.max(65, Math.min(WORLD_SIZE - 65, u.y + u.vy * dt));
    }

    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.hp <= 0) {
        this.spawnExplosion(u.x, u.y, u.faction, u.tier >= 2);
        this.units.splice(i, 1);
      }
    }

    for (let i = this.buildings.length - 1; i >= 0; i--) {
      const b = this.buildings[i];
      if (b.hp <= 0) {
        this.spawnExplosion(b.x, b.y, b.faction, true);
        this.buildings.splice(i, 1);
      }
    }
  }

  private fireProjectile(
    faction: ActiveFaction,
    tier: Tier,
    sx: number,
    sy: number,
    tx: number,
    ty: number,
    damage: number,
    splashRadius: number,
    slowFactor: number,
    shoveForce: number
  ): void {
    const dist = Math.hypot(tx - sx, ty - sy);
    const speed = tier === 3 ? 420 : tier === 2 ? 490 : 540;
    const duration = Math.max(0.08, dist / speed);
    this.projectiles.push({
      id: this.allocId(),
      faction,
      tier,
      x: sx,
      y: sy,
      startX: sx,
      startY: sy,
      targetX: tx,
      targetY: ty,
      progress: 0,
      duration,
      damage,
      splashRadius,
      slowFactor,
      shoveForce,
    });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.progress += dt / p.duration;
      const t = Math.min(1, p.progress);
      p.x = p.startX + (p.targetX - p.startX) * t;
      p.y = p.startY + (p.targetY - p.startY) * t;

      if (p.progress >= 1) {
        this.detonateProjectile(p);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private detonateProjectile(p: Projectile): void {
    const enemyFaction: ActiveFaction = p.faction === "fire" ? "water" : "fire";
    const theme = LAND_THEMES[p.faction];

    this.spawnRing(p.targetX, p.targetY, theme.accent, Math.max(18, p.splashRadius));
    const sparkCount = p.tier === 3 ? 16 : p.tier === 2 ? 10 : 6;
    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * (p.tier * 55);
      this.pushParticle({
        x: p.targetX,
        y: p.targetY,
        z: 6,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 40 + Math.random() * 75,
        life: 0.25 + Math.random() * 0.25,
        maxLife: 0.5,
        size: p.tier === 3 ? 3.5 : 2.3,
        color: i % 2 === 0 ? theme.accentBright : theme.accent,
        kind: p.faction === "water" && i % 3 === 0 ? "mist" : "spark",
      });
    }

    const hitRadius = Math.max(26, p.splashRadius);
    for (const u of this.units) {
      if (u.faction !== enemyFaction || u.hp <= 0) continue;
      const d = Math.hypot(u.x - p.targetX, u.y - p.targetY);
      if (d <= hitRadius + UNIT_SPECS[u.faction][u.tier].radius) {
        const falloff = d < 20 ? 1 : Math.max(0.45, 1 - d / (hitRadius + 24));
        u.hp -= p.damage * falloff;
        u.flashTimer = 0.12;
        if (p.slowFactor < 1) u.slowTimer = Math.max(u.slowTimer, 1.5);
        if (p.shoveForce > 0 && d > 0.1) {
          const sx = u.x - p.startX;
          const sy = u.y - p.startY;
          const sd = Math.hypot(sx, sy) || 1;
          u.vx += (sx / sd) * p.shoveForce;
          u.vy += (sy / sd) * p.shoveForce;
        }
        if (u.hp <= 0) {
          this.recordKill(p.faction, p.targetX, p.targetY);
        }
      }
    }

    for (const b of this.buildings) {
      if (b.faction !== enemyFaction || b.hp <= 0) continue;
      const d = Math.hypot(b.x - p.targetX, b.y - p.targetY);
      if (d <= hitRadius + b.radius) {
        b.hp -= p.damage;
        b.flashTimer = 0.12;
        if (b.hp <= 0) {
          this.recordKill(p.faction, b.x, b.y);
        }
      }
    }

    const ew = this.walls[enemyFaction];
    if (Math.hypot(ew.x - p.targetX, ew.y - p.targetY) <= hitRadius + ew.radius + 8) {
      ew.hp = Math.max(0, ew.hp - p.damage * (p.tier === 3 ? 1.35 : 1) *
        (BALANCE.wallDamageMult + Math.max(0, (this.time - BALANCE.wallDamageRampAfter) / 60) * BALANCE.wallDamageRampPerMin));
      ew.flashTimer = 0.14;
      if (enemyFaction === this.playerFaction && this.wallWarnCooldown <= 0) {
        this.wallWarnCooldown = 8;
        this.showBanner("WARNING · FIRE WALL UNDER SIEGE", 2.4);
      }
      if (ew.hp <= 0 && !this.winner) {
        this.winner = p.faction;
        this.spawnExplosion(ew.x, ew.y, enemyFaction, true);
        this.spawnExplosion(ew.x - 32, ew.y + 24, enemyFaction, true);
        this.spawnExplosion(ew.x + 34, ew.y - 26, enemyFaction, true);
        this.requestShake(14);
        sound.playExplosion(true);
        this.showBanner(
          p.faction === this.playerFaction ? "WATER WALL SHATTERED · VICTORY" : "FIRE WALL FALLEN · DEFEAT",
          5
        );
      }
    }
  }

  private recordKill(killerFaction: ActiveFaction, kx: number, ky: number): void {
    const fs = this.factions[killerFaction];
    const conduits = this.countBuildings(killerFaction, "conduit");
    const evoGain = 1 + conduits * 0.5;
    fs.kills += 1;
    fs.evoPoints += evoGain;
    fs.essence += 12;

    let bestU: Unit | null = null;
    let bestD = 260;
    for (const u of this.units) {
      if (u.faction !== killerFaction || u.hp <= 0) continue;
      const d = Math.hypot(u.x - kx, u.y - ky);
      if (d < bestD) {
        bestD = d;
        bestU = u;
      }
    }
    if (bestU) {
      bestU.kills++;
      const needed = bestU.tier === 1 ? 3 : bestU.tier === 2 ? 4 : 999;
      if (bestU.kills >= needed && bestU.tier < 3) {
        this.evolveUnit(bestU, (bestU.tier + 1) as Tier);
      }
    }

    if (fs.tier === 1 && fs.evoPoints >= EVO_THRESHOLDS[2]) {
      this.evolveFaction(killerFaction, 2);
    } else if (fs.tier === 2 && fs.evoPoints >= EVO_THRESHOLDS[3]) {
      this.evolveFaction(killerFaction, 3);
    }
  }

  private evolveFaction(faction: ActiveFaction, newTier: Tier): void {
    const fs = this.factions[faction];
    fs.tier = newTier;
    const spec = UNIT_SPECS[faction][newTier];
    const theme = LAND_THEMES[faction];

    const candidates = this.units
      .filter((u) => u.faction === faction && u.tier < newTier)
      .sort((a, b) => b.kills - a.kills)
      .slice(0, 2);
    for (const u of candidates) {
      this.evolveUnit(u, newTier);
    }

    if (faction === this.playerFaction) {
      sound.playEvolve();
      this.showBanner("EVOLUTION UNLOCKED · TIER " + newTier + " " + spec.name.toUpperCase(), 3.6);
    }
    const home = this.cores.find((c) => c.isHome && c.owner === faction);
    if (home) {
      this.spawnEvolutionPillar(home.x, home.y, theme.accent, theme.accentBright);
    }
  }

  private evolveUnit(u: Unit, newTier: Tier): void {
    u.tier = newTier;
    u.kills = 0;
    const spec = UNIT_SPECS[u.faction][newTier];
    u.maxHp = spec.maxHp;
    u.hp = spec.maxHp;
    u.evolveFlash = 1.4;
    this.factions[u.faction].evolutions++;

    const theme = LAND_THEMES[u.faction];
    this.spawnEvolutionPillar(u.x, u.y, theme.accent, theme.accentBright);
    this.addText(u.x, u.y - 26, "EVOLVED · " + spec.name.toUpperCase(), theme.accentBright);
    this.lastEvolution = {
      time: this.time,
      x: u.x,
      y: u.y,
      faction: u.faction,
      tier: newTier,
      name: spec.name,
    };
    if (u.faction === this.playerFaction) sound.playEvolve();
  }

  private spawnEvolutionPillar(x: number, y: number, color: string, bright: string): void {
    this.pushParticle({
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 1.05,
      maxLife: 1.05,
      size: 36,
      color: bright,
      kind: "pillar",
    });
    this.spawnRing(x, y, bright, 72);
    this.spawnRing(x, y, color, 44);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      this.pushParticle({
        x: x + Math.cos(a) * 18,
        y: y + Math.sin(a) * 18,
        z: 4 + (i % 5) * 6,
        vx: Math.cos(a) * 42,
        vy: Math.sin(a) * 42,
        vz: 85 + Math.random() * 65,
        life: 0.75 + Math.random() * 0.35,
        maxLife: 1.1,
        size: 3.4,
        color: i % 2 === 0 ? bright : color,
        kind: "ember",
      });
    }
  }

  public spawnExplosion(x: number, y: number, faction: ActiveFaction, heavy: boolean): void {
    const theme = LAND_THEMES[faction];
    const sparks = heavy ? 26 : 14;
    const smokes = heavy ? 9 : 4;

    if (this.scorches.length > 65) this.scorches.shift();
    this.scorches.push({ x, y, radius: heavy ? 36 : 20, alpha: 0.55 });

    this.spawnRing(x, y, theme.accentBright, heavy ? 68 : 34);
    for (let i = 0; i < sparks; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * (heavy ? 185 : 115);
      this.pushParticle({
        x,
        y,
        z: 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 65 + Math.random() * (heavy ? 130 : 80),
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: heavy ? 4.2 : 2.8,
        color: i % 3 === 0 ? "#ffffff" : i % 2 === 0 ? theme.accentBright : theme.accent,
        kind: "spark",
      });
    }
    for (let i = 0; i < smokes; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 12 + Math.random() * 34;
      this.pushParticle({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 14,
        z: 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 24 + Math.random() * 26,
        life: 0.7 + Math.random() * 0.5,
        maxLife: 1.2,
        size: heavy ? 22 : 13,
        color: "#1a1e24",
        kind: "smoke",
      });
    }
    this.requestShake(heavy ? 7 : 2.8);
    if (heavy) sound.playExplosion(true);
    else if (Math.random() < 0.45) sound.playExplosion(false);
  }

  private spawnRing(x: number, y: number, color: string, size: number): void {
    this.pushParticle({
      x,
      y,
      z: 2,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0.36,
      maxLife: 0.36,
      size,
      color,
      kind: "ring",
    });
  }

  private pushParticle(p: Particle): void {
    if (this.particles.length >= MAX_PARTICLES) {
      this.particles.shift();
    }
    this.particles.push(p);
  }

  private addText(x: number, y: number, text: string, color: string): void {
    this.texts.push({ x, y, text, color, life: 1.75, maxLife: 1.75 });
  }

  private requestShake(amount: number): void {
    if (!this.shakeEnabled) return;
    this.cameraShakeRequest = Math.min(16, Math.max(this.cameraShakeRequest, amount));
  }

  private updateVfx(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === "spark") {
        p.vz -= 260 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z = Math.max(0, p.z + p.vz * dt);
        if (p.z === 0) {
          p.vx *= 0.6;
          p.vy *= 0.6;
        }
      } else if (p.kind === "smoke" || p.kind === "ember" || p.kind === "mist") {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y -= 14 * dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }

    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const c = this.pulses[i];
      c.life -= dt;
      if (c.life <= 0) this.pulses.splice(i, 1);
    }
  }

  private findNearestEnemyUnit(faction: ActiveFaction, x: number, y: number, maxRange: number): Unit | null {
    let best: Unit | null = null;
    let bestD = maxRange;
    for (const u of this.units) {
      if (u.faction === faction || u.hp <= 0) continue;
      const d = Math.hypot(u.x - x, u.y - y);
      if (d < bestD) {
        bestD = d;
        best = u;
      }
    }
    return best;
  }

  private findNearestEnemyBuilding(faction: ActiveFaction, x: number, y: number, maxRange: number): Building | null {
    let best: Building | null = null;
    let bestD = maxRange;
    for (const b of this.buildings) {
      if (b.faction === faction || b.hp <= 0) continue;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  private findEntityById(id: number, faction: ActiveFaction): { id: number; x: number; y: number; radius: number } | null {
    const w = this.walls[faction];
    if (w.id === id && w.hp > 0) return { id: w.id, x: w.x, y: w.y, radius: w.radius };
    for (const u of this.units) {
      if (u.id === id && u.faction === faction && u.hp > 0) {
        return { id: u.id, x: u.x, y: u.y, radius: UNIT_SPECS[u.faction][u.tier].radius };
      }
    }
    for (const b of this.buildings) {
      if (b.id === id && b.faction === faction && b.hp > 0) {
        return { id: b.id, x: b.x, y: b.y, radius: b.radius };
      }
    }
    return null;
  }

  public getBattleFocus(): { x: number; y: number; intensity: number } {
    let bestX = 900;
    let bestY = 900;
    let bestScore = 0;
    for (const u of this.units) {
      if (u.faction !== "fire") continue;
      let score = 0;
      for (const o of this.units) {
        if (o.faction === "water" && Math.hypot(o.x - u.x, o.y - u.y) < 260) {
          score += o.tier;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestX = u.x;
        bestY = u.y;
      }
    }
    return { x: bestX, y: bestY, intensity: bestScore };
  }

  private runCommanderAI(faction: ActiveFaction): void {
    const ai = BALANCE.ai[faction];
    const fs = this.factions[faction];
    const enemyWall = this.walls[faction === "fire" ? "water" : "fire"];

    const relays = this.countBuildings(faction, "relay");
    const turrets = this.countBuildings(faction, "turret");
    const conduits = this.countBuildings(faction, "conduit");

    const buildSpots =
      faction === "fire"
        ? [
            { x: 350, y: 1290 },
            { x: 520, y: 1450 },
            { x: 260, y: 1360 },
            { x: 480, y: 1290 },
          ]
        : [
            { x: 1450, y: 510 },
            { x: 1280, y: 350 },
            { x: 1540, y: 440 },
            { x: 1320, y: 510 },
          ];

    const tryBuild = (kind: BuildingKind) => {
      for (const s of buildSpots) {
        if (this.canPlaceBuilding(faction, kind, s.x, s.y)) {
          this.placeBuilding(faction, kind, s.x, s.y);
          return true;
        }
      }
      return false;
    };

    if (relays < 1 && fs.essence >= BUILDING_SPECS.relay.cost) {
      tryBuild("relay");
    } else if (conduits < 1 && fs.essence >= BUILDING_SPECS.conduit.cost) {
      tryBuild("conduit");
    } else if (turrets < 2 && fs.essence >= BUILDING_SPECS.turret.cost && this.time > BALANCE.ai.turretAfter) {
      tryBuild("turret");
    }

    const desiredTier: Tier = fs.tier;
    if (fs.essence >= UNIT_SPECS[faction][desiredTier].cost + ai.trainReserve) {
      this.trainUnit(faction, desiredTier);
    }

    const myUnits = this.units.filter((u) => u.faction === faction);
    const idleOrReady = myUnits.filter((u) => u.order === "idle");

    const unclaimed = this.cores.filter((c) => !c.isHome && c.owner !== faction);
    if (unclaimed.length > 0 && myUnits.length >= 4 && this.time < BALANCE.latePushAfter) {
      const targetCore = unclaimed.sort(
        (a, b) =>
          Math.hypot(a.x - this.walls[faction].x, a.y - this.walls[faction].y) -
          Math.hypot(b.x - this.walls[faction].x, b.y - this.walls[faction].y)
      )[0];
      const squad = (idleOrReady.length >= 3 ? idleOrReady : myUnits).slice(0, ai.claimSquad);
      this.issueCommand(squad, "attackMove", targetCore.x, targetCore.y);
    }

    const pushThreshold = ai.pushThreshold;
    if (myUnits.length >= pushThreshold) {
      const attackers = myUnits.filter((u) => u.order === "idle" || this.time > ai.pushAllAfter);
      if (attackers.length >= 5) {
        this.issueCommand(attackers, "attackMove", enemyWall.x, enemyWall.y, enemyWall.id);
      }
    }
  }
}
