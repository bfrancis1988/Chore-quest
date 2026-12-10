import { autoBattle, smartAction, type BattleAction, type BattleState } from './battle';
import { chapterForLevel } from './content/chapters';
import { FULL_GEAR_SET_COST, GEAR_PRICES, GEAR_SLOTS, STARTER_GEAR, hasFullGear, petStage } from './hero';
import { battleRewards } from './monsters';
import { addCourage, choreReward, levelForXp } from './rewards';
import type { Difficulty, GearSlot, GearTier, HeroClass, HeroGear, PetStage } from './types';

export interface SimulateOptions {
  readonly days: number;
  /** Approved chores per day (may be fractional, e.g. 3.5 alternates 3 and 4). */
  readonly choresPerDay: number;
  /** Average chore difficulty 1-5 (may be fractional; chores mix the two nearest difficulties). */
  readonly avgDifficulty: number;
  /** Battles per day. The first is the free Patrol; the rest cost 1 Courage each and are skipped without Courage. */
  readonly battlesPerDay: number;
  readonly heroClass?: HeroClass;
  readonly seed?: number;
  /** 'smart' = skill when ready, companion once, else strike. 'strike' = strike only. */
  readonly policy?: 'smart' | 'strike';
  /** Buy the cheapest next gear upgrade whenever affordable (default true). */
  readonly buyGear?: boolean;
  /** Gold multiplier on chores (0.5 = every chore mastered). Default 1. */
  readonly masteryMultiplier?: number;
  /** Starting courage (addKid starter wallet = 3). */
  readonly startingCourage?: number;
}

export interface SimDay {
  /** 1-based day number. State is at the end of this day. */
  readonly day: number;
  readonly level: number;
  readonly xp: number;
  readonly gold: number;
  readonly stars: number;
  readonly courage: number;
  readonly gear: HeroGear;
  readonly petStage: PetStage;
  readonly lifetimeChores: number;
  /** Cumulative gold earned from all sources (chores, courage overflow, battles). */
  readonly goldEarned: number;
  /** Cumulative gold spent on gear. */
  readonly goldSpent: number;
  readonly battlesWon: number;
  readonly battlesLost: number;
  readonly fullGear: boolean;
}

export interface SimulateResult {
  readonly days: readonly SimDay[];
  /** level -> first day (end of day) the hero was at that level or higher. */
  readonly levelReachedDay: Readonly<Record<number, number>>;
  /** First day the hero owns the full tier-3 set (when buyGear), or has earned 5,800 Gold total (buyGear false). */
  readonly fullGearDay: number | null;
}

/** Deterministic spread of a fractional rate: the count for step i so the running average equals `rate`. */
function spread(rate: number, i: number): number {
  return Math.floor((i + 1) * rate + 1e-9) - Math.floor(i * rate + 1e-9);
}

function clampDifficulty(n: number): Difficulty {
  const d = Math.min(5, Math.max(1, Math.round(n)));
  return d as Difficulty;
}

function strikeOnly(_state: BattleState): BattleAction {
  return 'strike';
}

/** Cheapest next upgrade (lowest next tier first, slot order weapon, armor, helm, charm). */
function nextUpgrade(gear: HeroGear): { slot: GearSlot; tier: 1 | 2 | 3; price: number } | null {
  let best: { slot: GearSlot; tier: 1 | 2 | 3; price: number } | null = null;
  for (const slot of GEAR_SLOTS) {
    const cur = gear[slot];
    if (cur >= 3) continue;
    const tier = (cur + 1) as 1 | 2 | 3;
    const price = GEAR_PRICES[tier];
    if (!best || price < best.price) best = { slot, tier, price };
  }
  return best;
}

/**
 * Economy simulation: one kid doing chores and battles every day, buying gear greedily.
 * Battles are real engine battles (createBattle/applyAction) against the chapter matching the hero's level,
 * cycling through that chapter's 10 monsters.
 */
export function simulate(opts: SimulateOptions): SimulateResult {
  const { days, choresPerDay, avgDifficulty, battlesPerDay } = opts;
  if (!Number.isInteger(days) || days < 0) throw new RangeError('days must be a non-negative integer');
  if (!(choresPerDay >= 0) || !(battlesPerDay >= 0)) throw new RangeError('rates must be >= 0');
  if (!(avgDifficulty >= 1 && avgDifficulty <= 5)) throw new RangeError('avgDifficulty must be 1-5');

  const heroClass = opts.heroClass ?? 'knight';
  const seed = (opts.seed ?? 1) >>> 0;
  const policy = opts.policy === 'strike' ? strikeOnly : smartAction;
  const buyGear = opts.buyGear ?? true;
  const mult = opts.masteryMultiplier ?? 1;

  let xp = 0;
  let gold = 0;
  let stars = 0;
  let courage = opts.startingCourage ?? 3;
  let gear: Record<GearSlot, GearTier> = { ...STARTER_GEAR };
  let lifetimeChores = 0;
  let goldEarned = 0;
  let goldSpent = 0;
  let battlesWon = 0;
  let battlesLost = 0;
  let choreIndex = 0;
  let battleIndex = 0;

  const out: SimDay[] = [];
  const levelReachedDay: Record<number, number> = { 1: 0 };
  let fullGearDay: number | null = null;

  for (let day = 1; day <= days; day += 1) {
    // Chores
    const nChores = spread(choresPerDay, day - 1);
    for (let i = 0; i < nChores; i += 1) {
      const d = clampDifficulty(1 + spread(avgDifficulty - 1, choreIndex));
      choreIndex += 1;
      const r = choreReward(d, { masteryMultiplier: mult });
      xp += r.xp;
      stars += r.stars;
      const c = addCourage(courage, r.courage);
      courage = c.courage;
      gold += r.gold + c.overflowGold;
      goldEarned += r.gold + c.overflowGold;
      lifetimeChores += 1;
    }

    // Battles
    const nBattles = spread(battlesPerDay, day - 1);
    for (let b = 0; b < nBattles; b += 1) {
      if (b > 0) {
        if (courage < 1) break;
        courage -= 1;
      }
      const level = levelForXp(xp).level;
      const chapter = chapterForLevel(level);
      const monster = chapter.monsters[battleIndex % chapter.monsters.length];
      if (!monster) break;
      const battleSeed = (Math.imul(seed ^ 0x9e3779b9, 2654435761) + Math.imul(battleIndex + 1, 40503)) >>> 0;
      battleIndex += 1;
      const result = autoBattle(
        { seed: battleSeed, hero: { level, heroClass, gear, petStage: petStage(lifetimeChores) }, monster },
        policy,
      );
      const reward = battleRewards(monster, result.won);
      xp += reward.xp;
      gold += reward.gold;
      goldEarned += reward.gold;
      if (result.won) battlesWon += 1;
      else battlesLost += 1;
    }

    // Shop
    if (buyGear) {
      for (let up = nextUpgrade(gear); up && gold >= up.price; up = nextUpgrade(gear)) {
        gold -= up.price;
        goldSpent += up.price;
        gear = { ...gear, [up.slot]: up.tier };
      }
    }

    const level = levelForXp(xp).level;
    for (let l = 2; l <= level; l += 1) if (levelReachedDay[l] === undefined) levelReachedDay[l] = day;
    const full = buyGear ? hasFullGear(gear) : goldEarned >= FULL_GEAR_SET_COST;
    if (full && fullGearDay === null) fullGearDay = day;

    out.push({
      day,
      level,
      xp,
      gold,
      stars,
      courage,
      gear: { ...gear },
      petStage: petStage(lifetimeChores),
      lifetimeChores,
      goldEarned,
      goldSpent,
      battlesWon,
      battlesLost,
      fullGear: full,
    });
  }

  return { days: out, levelReachedDay, fullGearDay };
}
