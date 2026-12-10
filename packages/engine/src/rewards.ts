import type { Difficulty } from './types';

export const DIFFICULTIES: readonly Difficulty[] = [1, 2, 3, 4, 5];

export function isDifficulty(value: unknown): value is Difficulty {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

function assertDifficulty(d: number): asserts d is Difficulty {
  if (!isDifficulty(d)) throw new RangeError(`difficulty must be an integer 1-5, got ${String(d)}`);
}

function assertNonNegativeInt(name: string, n: number): void {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`${name} must be a non-negative integer, got ${String(n)}`);
}

// ---------------------------------------------------------------------------
// Chore rewards
// ---------------------------------------------------------------------------

export interface ChoreReward {
  readonly xp: number;
  readonly gold: number;
  readonly stars: number;
  readonly courage: number;
  readonly raidDamage: number;
}

export interface ChoreRewardOptions {
  /** 1 normally, MASTERY_GOLD_MULTIPLIER (0.5) for a mastered chore. Applies to gold only. */
  readonly masteryMultiplier?: number;
}

/**
 * Reward for one approved chore of difficulty d:
 * xp 20d, gold round(10d x mult), stars d, courage 2 if d >= 4 else 1, raidDamage 10d.
 */
export function choreReward(d: Difficulty, opts: ChoreRewardOptions = {}): ChoreReward {
  assertDifficulty(d);
  const mult = opts.masteryMultiplier ?? 1;
  if (!Number.isFinite(mult) || mult < 0) throw new RangeError(`masteryMultiplier must be >= 0, got ${String(mult)}`);
  return {
    xp: 20 * d,
    gold: Math.round(10 * d * mult),
    stars: d,
    courage: d >= 4 ? 2 : 1,
    raidDamage: 10 * d,
  };
}

// ---------------------------------------------------------------------------
// Courage
// ---------------------------------------------------------------------------

export const COURAGE_CAP = 10;
/** Gold paid for each point of courage earned above the cap. */
export const COURAGE_OVERFLOW_GOLD = 5;

export interface CourageResult {
  readonly courage: number;
  readonly overflowGold: number;
}

/** Add earned courage. Anything above COURAGE_CAP converts to 5 Gold per point. */
export function addCourage(current: number, amount: number): CourageResult {
  assertNonNegativeInt('current courage', current);
  assertNonNegativeInt('courage amount', amount);
  // Nothing ever decays: a stored value above the cap (should not happen) is kept, and new points overflow.
  const room = Math.max(0, COURAGE_CAP - current);
  const kept = Math.min(amount, room);
  const overflow = amount - kept;
  return { courage: current + kept, overflowGold: overflow * COURAGE_OVERFLOW_GOLD };
}

// ---------------------------------------------------------------------------
// Levels
// ---------------------------------------------------------------------------

/** XP needed to go from `level` to `level + 1`: 150 + 50 x level. */
export function xpToNext(level: number): number {
  if (!Number.isInteger(level) || level < 1) throw new RangeError(`level must be an integer >= 1, got ${String(level)}`);
  return 150 + 50 * level;
}

/** Total XP needed to reach `level` from level 1 with 0 XP. */
export function totalXpForLevel(level: number): number {
  if (!Number.isInteger(level) || level < 1) throw new RangeError(`level must be an integer >= 1, got ${String(level)}`);
  // sum_{l=1}^{L-1} (150 + 50 l) = 150 (L-1) + 25 L (L-1)
  return 150 * (level - 1) + 25 * level * (level - 1);
}

export interface LevelInfo {
  /** Current level, starting at 1. */
  readonly level: number;
  /** XP earned inside the current level. */
  readonly intoLevel: number;
  /** Size of the current level (xpToNext(level)); XP still needed = toNext - intoLevel. */
  readonly toNext: number;
}

export function levelForXp(totalXp: number): LevelInfo {
  assertNonNegativeInt('totalXp', totalXp);
  let level = 1;
  let remaining = totalXp;
  while (remaining >= xpToNext(level)) {
    remaining -= xpToNext(level);
    level += 1;
  }
  return { level, intoLevel: remaining, toNext: xpToNext(level) };
}
