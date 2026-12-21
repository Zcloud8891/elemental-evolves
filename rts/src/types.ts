export type LandId = "fire" | "water" | "earth" | "light" | "dark";
export type ActiveFaction = "fire" | "water";
export type Tier = 1 | 2 | 3;
export type BuildingKind = "relay" | "turret" | "conduit";

export interface FactionTheme {
  id: LandId;
  name: string;
  trait: string;
  baseDark: string;
  baseMid: string;
  accent: string;
  accentBright: string;
  glow: string;
  vein: string;
}

export const LAND_THEMES: Record<LandId, FactionTheme> = {
  fire: {
    id: "fire",
    name: "Fire",
    trait: "Fast · Splash Hit",
    baseDark: "#241918",
    baseMid: "#5a2b20",
    accent: "#ff5a1f",
    accentBright: "#ffb84d",
    glow: "rgba(255, 90, 31, 0.55)",
    vein: "#ff6624",
  },
  water: {
    id: "water",
    name: "Water",
    trait: "Shoves & Slows",
    baseDark: "#141f29",
    baseMid: "#2c4c63",
    accent: "#2ce6ff",
    accentBright: "#bdf7ff",
    glow: "rgba(44, 230, 255, 0.5)",
    vein: "#29d8f5",
  },
  earth: {
    id: "earth",
    name: "Earth",
    trait: "Armored · Roots",
    baseDark: "#22201b",
    baseMid: "#574b38",
    accent: "#c99a3b",
    accentBright: "#f0d07a",
    glow: "rgba(201, 154, 59, 0.45)",
    vein: "#b88a30",
  },
  light: {
    id: "light",
    name: "Light",
    trait: "Mends Allies",
    baseDark: "#25231e",
    baseMid: "#6e654b",
    accent: "#ffe680",
    accentBright: "#ffffff",
    glow: "rgba(255, 230, 128, 0.5)",
    vein: "#f5dc78",
  },
  dark: {
    id: "dark",
    name: "Dark",
    trait: "Poison · Execute",
    baseDark: "#16131c",
    baseMid: "#39264a",
    accent: "#a84dff",
    accentBright: "#ff4f7b",
    glow: "rgba(168, 77, 255, 0.5)",
    vein: "#983ef0",
  },
};

export interface UnitSpec {
  tier: Tier;
  name: string;
  role: string;
  cost: number;
  maxHp: number;
  damage: number;
  range: number;
  speed: number;
  fireRate: number; // seconds per shot
  radius: number;
  splashRadius: number;
  slowFactor: number;
  shoveForce: number;
}

export const UNIT_SPECS: Record<ActiveFaction, Record<Tier, UnitSpec>> = {
  fire: {
    1: {
      tier: 1,
      name: "Emberling",
      role: "T1 Striker · Fast · Splash",
      cost: 30,
      maxHp: 110,
      damage: 15,
      range: 130,
      speed: 108,
      fireRate: 0.78,
      radius: 13,
      splashRadius: 34,
      slowFactor: 1,
      shoveForce: 0,
    },
    2: {
      tier: 2,
      name: "Cinderhound",
      role: "T2 Assault Tank · Heavy Splash",
      cost: 65,
      maxHp: 245,
      damage: 34,
      range: 165,
      speed: 88,
      fireRate: 1.05,
      radius: 18,
      splashRadius: 56,
      slowFactor: 1,
      shoveForce: 0,
    },
    3: {
      tier: 3,
      name: "Pyre Titan",
      role: "T3 Siege Strider · Wall Breaker",
      cost: 120,
      maxHp: 520,
      damage: 74,
      range: 215,
      speed: 68,
      fireRate: 1.35,
      radius: 25,
      splashRadius: 82,
      slowFactor: 1,
      shoveForce: 0,
    },
  },
  water: {
    1: {
      tier: 1,
      name: "Tideborn",
      role: "T1 Skimmer · Shove & Slow",
      cost: 30,
      maxHp: 118,
      damage: 13,
      range: 142,
      speed: 98,
      fireRate: 0.82,
      radius: 13,
      splashRadius: 16,
      slowFactor: 0.62,
      shoveForce: 26,
    },
    2: {
      tier: 2,
      name: "Riptide Lancer",
      role: "T2 Cryo-Cruiser · Shove & Slow",
      cost: 65,
      maxHp: 265,
      damage: 28,
      range: 178,
      speed: 82,
      fireRate: 1.08,
      radius: 18,
      splashRadius: 34,
      slowFactor: 0.55,
      shoveForce: 40,
    },
    3: {
      tier: 3,
      name: "Abyssal Leviathan",
      role: "T3 Dreadnought · Cryo Surge",
      cost: 120,
      maxHp: 560,
      damage: 62,
      range: 220,
      speed: 64,
      fireRate: 1.4,
      radius: 25,
      splashRadius: 62,
      slowFactor: 0.5,
      shoveForce: 54,
    },
  },
};

export interface BuildingSpec {
  kind: BuildingKind;
  name: string;
  cost: number;
  maxHp: number;
  radius: number;
  desc: string;
}

export const BUILDING_SPECS: Record<BuildingKind, BuildingSpec> = {
  relay: {
    kind: "relay",
    name: "Forge Relay",
    cost: 90,
    maxHp: 460,
    radius: 30,
    desc: "+35% Auto-Spawn Speed",
  },
  turret: {
    kind: "turret",
    name: "Aegis Turret",
    cost: 75,
    maxHp: 380,
    radius: 24,
    desc: "Long-Range Point Defense",
  },
  conduit: {
    kind: "conduit",
    name: "Evo Conduit",
    cost: 130,
    maxHp: 520,
    radius: 32,
    desc: "+50% Kill Evolution & Essence",
  },
};

export const EVO_THRESHOLDS: Record<Tier, number> = {
  1: 0,
  2: 8,
  3: 20,
};

export interface Vec2 {
  x: number;
  y: number;
}

export interface Unit {
  id: number;
  faction: ActiveFaction;
  tier: Tier;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  kills: number;
  cooldown: number;
  slowTimer: number;
  flashTimer: number;
  evolveFlash: number;
  order: "idle" | "move" | "attackMove" | "attack";
  targetX: number;
  targetY: number;
  targetId: number | null;
  selected: boolean;
  group: number | null;
}

export interface Building {
  id: number;
  faction: ActiveFaction;
  kind: BuildingKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  cooldown: number;
  turretAngle: number;
  flashTimer: number;
  buildAnim: number;
  selected: boolean;
}

export interface CoreNode {
  id: number;
  name: string;
  x: number;
  y: number;
  owner: ActiveFaction | "neutral";
  captureFaction: ActiveFaction | null;
  captureProgress: number; // 0..1
  spawnTimer: number;
  isHome: boolean;
}

export interface WallFort {
  id: number;
  faction: ActiveFaction;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  radius: number;
  flashTimer: number;
}

export interface Projectile {
  id: number;
  faction: ActiveFaction;
  tier: Tier;
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  duration: number;
  damage: number;
  splashRadius: number;
  slowFactor: number;
  shoveForce: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: "spark" | "smoke" | "ring" | "ember" | "pillar" | "mist";
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface CommandPulse {
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FactionState {
  essence: number;
  kills: number;
  evoPoints: number;
  tier: Tier;
  unitsTrained: number;
  evolutions: number;
  buildingsBuilt: number;
  coresClaimed: number;
}
