import { gearBonus } from './gear';
import type { GearPiece, MonsterTier } from './types';

/** A 2.0 monster. Raw 1.x stats are not used; battle stats come from scaleMonster(). */
export interface MonsterDef {
  /** Stable slug, e.g. 'dust-bunny'. Store this in battles/raids. */
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  /** 1-10 */
  readonly realm: number;
  /** 1-5 (realms 1-2 = chapter 1, ...) */
  readonly chapter: number;
  /** Difficulty tier 1-5, equal to the chapter number. */
  readonly tier: MonsterTier;
  readonly boss: boolean;
  /** Island-map mini boss: tougher than a regular monster, easier than a boss. */
  readonly miniBoss?: boolean;
  /** Belongs to an island roster only, never to a chapter's monster list. */
  readonly islandOnly?: boolean;
}

/** Monster battle stats for a specific hero level. */
export interface ScaledMonster {
  readonly id: string;
  readonly name: string;
  readonly emoji: string;
  readonly boss: boolean;
  readonly tier: MonsterTier;
  readonly level: number;
  readonly maxHp: number;
  readonly attack: number;
  readonly defense: number;
}

// ---------------------------------------------------------------------------
// Balance knobs (see README "Balance notes")
// ---------------------------------------------------------------------------

/**
 * Gear the scaling assumes a hero of a given level has in every slot (tier and slot level).
 * Set a little below what the economy simulation's keen kid has at that level, so kids who manage
 * their gear feel stronger, and late-game monsters keep up with Epic and Legendary gear.
 */
export const EXPECTED_GEAR_BY_LEVEL: readonly { readonly minLevel: number; readonly piece: GearPiece }[] = [
  { minLevel: 1, piece: { tier: 0, level: 1 } },
  { minLevel: 6, piece: { tier: 1, level: 2 } },
  { minLevel: 11, piece: { tier: 2, level: 4 } },
  { minLevel: 16, piece: { tier: 3, level: 5 } },
  { minLevel: 21, piece: { tier: 3, level: 6 } },
  { minLevel: 26, piece: { tier: 4, level: 7 } },
  { minLevel: 36, piece: { tier: 5, level: 8 } },
  { minLevel: 46, piece: { tier: 5, level: 9 } },
];

/** Minimum gear each chapter's monsters are built for, so a low-level hero still finds later chapters hard. */
export const CHAPTER_GEAR_FLOOR: Readonly<Record<MonsterTier, GearPiece>> = {
  1: { tier: 0, level: 1 },
  2: { tier: 1, level: 2 },
  3: { tier: 2, level: 4 },
  4: { tier: 3, level: 5 },
  5: { tier: 3, level: 6 },
};

/**
 * Gear the scaling assumes: the level curve, or the chapter's floor when that is stronger
 * (compared by tier, then level). Without a chapter, the level curve alone.
 */
export function expectedGearPiece(heroLevel: number, monsterTier?: MonsterTier): GearPiece {
  let piece: GearPiece = { tier: 0, level: 1 };
  for (const row of EXPECTED_GEAR_BY_LEVEL) if (heroLevel >= row.minLevel) piece = row.piece;
  if (monsterTier === undefined) return piece;
  const floor = CHAPTER_GEAR_FLOOR[monsterTier];
  return floor.tier > piece.tier || (floor.tier === piece.tier && floor.level > piece.level) ? floor : piece;
}

/** Hero level each chapter is designed for (used by the app map and by simulate()). */
export const CHAPTER_RECOMMENDED_LEVEL: Readonly<Record<MonsterTier, number>> = { 1: 1, 2: 6, 3: 11, 4: 16, 5: 21 };

export const MONSTER_SCALING = {
  /** Monster defense as a fraction of the reference hero's attack: base + perTier x (tier - 1). */
  defenseFraction: { base: 0.15, perTier: 0.01 },
  /** Reference-hero strikes (no crits) needed to defeat the monster. */
  hitsToDefeat: { regular: { base: 5, perTier: 0.1 }, mini: { base: 7.2, perTier: 0.1 }, boss: { base: 9.3, perTier: 0.1 } },
  /** Damage per monster hit as a fraction of the reference hero's max HP. */
  hitFraction: { regular: { base: 0.07, perTier: 0.0075 }, mini: { base: 0.072, perTier: 0.0075 }, boss: { base: 0.075, perTier: 0.0075 } },
} as const;

/**
 * Scale a monster to the hero's level.
 *
 * Stats are built against a "reference hero" of the same level with no class bonus and the gear
 * expected at that level, or the chapter's floor if stronger (expectedGearPiece). For that hero, a regular monster takes about
 * 4-5 strikes (fewer with crits/skill) and a boss about 8 strikes (6-8 with skill). Each monster hit takes
 * roughly 8-12% of the reference hero's HP. Higher tiers raise defense, HP and hit size a little, so later
 * chapters feel harder; a hero with better gear than expected wins faster.
 */
export function scaleMonster(monster: MonsterDef, heroLevel: number): ScaledMonster {
  if (!Number.isInteger(heroLevel) || heroLevel < 1) throw new RangeError(`heroLevel must be an integer >= 1, got ${String(heroLevel)}`);
  const t = monster.tier;
  const g = expectedGearPiece(heroLevel, t);
  const L = heroLevel;
  const refAttack = 6 + 3 * L + gearBonus('weapon', g);
  const refDefense = 2 + L + gearBonus('shield', g);
  const refHp = 60 + 12 * L + gearBonus('chest', g) + gearBonus('helmet', g);
  const kind = monster.boss ? 'boss' : monster.miniBoss ? 'mini' : 'regular';
  const s = MONSTER_SCALING;

  const defenseExact = refAttack * (s.defenseFraction.base + s.defenseFraction.perTier * (t - 1));
  const defense = Math.round(defenseExact);
  // HP uses the unrounded reference damage so HP never dips between tiers because of rounding.
  // Expected boots add lucky hits, so the monster gets a little more HP (half the extra crit chance).
  const refDamage = Math.max(1, refAttack - defenseExact) * (1 + 0.5 * gearBonus('boots', g));
  const hits = s.hitsToDefeat[kind].base + s.hitsToDefeat[kind].perTier * (t - 1);
  const maxHp = Math.max(1, Math.round(refDamage * hits));
  const hitFraction = s.hitFraction[kind].base + s.hitFraction[kind].perTier * (t - 1);
  const attack = refDefense + Math.max(1, Math.round(refHp * hitFraction));

  return { id: monster.id, name: monster.name, emoji: monster.emoji, boss: monster.boss, tier: t, level: L, maxHp, attack, defense };
}

// ---------------------------------------------------------------------------
// Battle rewards
// ---------------------------------------------------------------------------

export interface BattleReward {
  readonly xp: number;
  readonly gold: number;
  readonly shards: number;
}

export const BATTLE_REWARDS = {
  /** Win reward for a regular monster: base + perTier x (tier - 1). */
  regular: { xp: { base: 6, perTier: 3 }, gold: { base: 8, perTier: 3 }, shards: 1 },
  /** Bosses pay this multiple of a regular monster's xp and gold. */
  bossMultiplier: 3,
  bossShards: 3,
  /** Island-map mini bosses pay this multiple of a regular monster. */
  miniMultiplier: 2,
  miniShards: 2,
  /** Share paid on a loss (no shards). */
  lossGoldShare: 0.5,
  lossXpShare: 0.25,
} as const;

/**
 * Battle reward. A win pays full xp/gold/shards. A loss pays 50% gold, 25% xp and no shards
 * (rounded down). Depends only on the monster (its tier and boss flag), not on hero level.
 */
export function battleRewards(monster: Pick<MonsterDef, 'tier' | 'boss' | 'miniBoss'>, won: boolean): BattleReward {
  const r = BATTLE_REWARDS;
  const t = monster.tier;
  const mult = monster.boss ? r.bossMultiplier : monster.miniBoss ? r.miniMultiplier : 1;
  const xp = (r.regular.xp.base + r.regular.xp.perTier * (t - 1)) * mult;
  const gold = (r.regular.gold.base + r.regular.gold.perTier * (t - 1)) * mult;
  const shards = monster.boss ? r.bossShards : monster.miniBoss ? r.miniShards : r.regular.shards;
  if (won) return { xp, gold, shards };
  return { xp: Math.floor(xp * r.lossXpShare), gold: Math.floor(gold * r.lossGoldShare), shards: 0 };
}
