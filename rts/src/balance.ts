import { BUILDING_SPECS, EVO_THRESHOLDS, UNIT_SPECS } from "./types";

/**
 * Single balance file for the RTS slice (scale pass, 2026-12-23).
 * Every number that sets match length, economy, evolution pace, commander
 * aggression or unit size lives here. Defaults below are the rts-slice values
 * plus the scale-pass multipliers, so tuning happens in one place.
 */
export const BALANCE = {
  wallMaxHp: 9000,
  /** Multiplies every unit's damage against walls (applied at impact). */
  wallDamageMult: 0.04,
  /** Multiplies building max HP. */
  buildingHpMult: 1,
  /** Multiplies each land's unit damage (matchup tuning). */
  factionDamageMult: { fire: 1, water: 1.2 },
  /** Multiplies unit max HP. */
  unitHpMult: 1,
  maxArmy: 56,

  income: { base: 7.5, perNeutralCore: 5.2, perConduit: 4.0 },
  coreSpawn: { home: 5.1, claimed: 7.6, relayBonus: 0.3 },
  evoThresholds: { 1: 0, 2: 8, 3: 20 } as Record<1 | 2 | 3, number>,

  /** Commander AI. "player" = the autoplay Fire commander, "ai" = Water. */
  ai: {
    turretAfter: 14,
    /** Fire commander (autoplay / AI-vs-AI Fire). */
    fire: { tick: 1.05, trainReserve: 10, pushThreshold: 8, claimSquad: 7, pushAllAfter: 480 },
    /** Water commander. */
    water: { tick: 1.35, trainReserve: 45, pushThreshold: 11, claimSquad: 5, pushAllAfter: 480 },
  },

  /** Claimed neutral cores send fresh units to the enemy wall only after this many seconds (later escalation). */
  claimedCoreMarchAfter: 240,

  /** Late-game escalation: after this many seconds both commanders stop diverting squads to cores and push the enemy wall. */
  latePushAfter: Infinity,

  /** Late siege escalation: wall damage multiplier grows by wallDamageRampPerMin for each minute past wallDamageRampAfter. */
  wallDamageRampAfter: 480,
  wallDamageRampPerMin: 0.04,

  /** Visual scale of every unit sprite (collision radii unchanged). */
  unitDrawScale: 1.75,
};

/** Applies BALANCE to the spec tables once, at module load. */
export function applyBalance(): void {
  for (const f of ["fire", "water"] as const) {
    for (const t of [1, 2, 3] as const) {
      UNIT_SPECS[f][t].damage = Math.round(UNIT_SPECS[f][t].damage * BALANCE.factionDamageMult[f] * 10) / 10;
      UNIT_SPECS[f][t].maxHp = Math.round(UNIT_SPECS[f][t].maxHp * BALANCE.unitHpMult);
    }
  }
  for (const b of Object.values(BUILDING_SPECS)) {
    b.maxHp = Math.round(b.maxHp * BALANCE.buildingHpMult);
  }
  EVO_THRESHOLDS[2] = BALANCE.evoThresholds[2];
  EVO_THRESHOLDS[3] = BALANCE.evoThresholds[3];
}
