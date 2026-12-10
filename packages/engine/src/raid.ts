import type { AgeBand } from './types';

/** Raid HP contributed per chore in a kid's weekly target. */
export const RAID_HP_PER_TARGET_CHORE = 20;
/** Each kid may deal up to this multiple of their own share of the boss HP. */
export const RAID_CAP_MULTIPLIER = 1.2;

/** Default weekly chore target by age band: 10 / 15 / 20. Parents can override per kid. */
export function raidTarget(ageBand: AgeBand): number {
  switch (ageBand) {
    case '5-6':
      return 10;
    case '7-9':
      return 15;
    case '10-12':
      return 20;
  }
}

/** Boss HP = sum of each kid's weekly target x 20. */
export function raidHp(targets: readonly number[]): number {
  return targets.reduce((sum, t) => sum + Math.max(0, t) * RAID_HP_PER_TARGET_CHORE, 0);
}

/** Max damage one kid can deal in a week: round(target x 20 x 1.2). */
export function raidDamageCap(target: number): number {
  return Math.round(Math.max(0, target) * RAID_HP_PER_TARGET_CHORE * RAID_CAP_MULTIPLIER);
}

/** Engine view of `families/{fid}/raids/{weekId}` (defeatedAt is a server timestamp, so here it is a flag). */
export interface RaidState {
  readonly weekId: string;
  readonly bossId: string;
  readonly hp: number;
  readonly maxHp: number;
  /** memberId -> damage dealt this week */
  readonly damageBy: Readonly<Record<string, number>>;
  /** memberId -> max damage this week */
  readonly caps: Readonly<Record<string, number>>;
  readonly defeated: boolean;
}

/** Build a week's raid from each kid's weekly target (memberId -> target). */
export function createRaid(input: { readonly weekId: string; readonly bossId: string; readonly targets: Readonly<Record<string, number>> }): RaidState {
  const ids = Object.keys(input.targets);
  const maxHp = raidHp(ids.map((id) => input.targets[id] ?? 0));
  const caps: Record<string, number> = {};
  const damageBy: Record<string, number> = {};
  for (const id of ids) {
    caps[id] = raidDamageCap(input.targets[id] ?? 0);
    damageBy[id] = 0;
  }
  return { weekId: input.weekId, bossId: input.bossId, hp: maxHp, maxHp, damageBy, caps, defeated: maxHp <= 0 };
}

export interface RaidDamageResult {
  readonly raid: RaidState;
  /** Damage actually applied after the kid's cap and the boss's remaining HP. */
  readonly applied: number;
  /** True only on the hit that defeated the boss. */
  readonly defeatedNow: boolean;
}

/**
 * Apply a kid's chore damage. Respects the kid's weekly cap (a kid with no cap entry deals 0),
 * never takes HP below 0, and does nothing once the boss is defeated.
 */
export function applyRaidDamage(raid: RaidState, memberId: string, dmg: number): RaidDamageResult {
  if (!Number.isFinite(dmg) || dmg < 0) throw new RangeError(`raid damage must be >= 0, got ${String(dmg)}`);
  if (raid.defeated || raid.hp <= 0) return { raid, applied: 0, defeatedNow: false };
  const cap = raid.caps[memberId] ?? 0;
  const dealt = raid.damageBy[memberId] ?? 0;
  const applied = Math.max(0, Math.min(Math.floor(dmg), cap - dealt, raid.hp));
  const hp = raid.hp - applied;
  const defeated = hp <= 0;
  return {
    raid: { ...raid, hp, damageBy: { ...raid.damageBy, [memberId]: dealt + applied }, defeated },
    applied,
    defeatedNow: defeated,
  };
}
