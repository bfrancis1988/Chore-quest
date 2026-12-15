import { autoBattle, smartAction, type BattleAction, type BattleState } from './battle';
import { chapterForLevel } from './content/chapters';
import {
  EMPTY_BAG,
  GEAR_SLOTS,
  ITEM_TIERS,
  SHOP_PRICE,
  STARTER_GEAR,
  bagCount,
  battleDrop,
  buyCommonItem,
  choreChest,
  combineItems,
  equipItem,
  levelUpSlot,
  receiveItem,
  type GearState,
} from './gear';
import { EVENT_LOOPS } from './content/storyTree';
import { EMPTY_LOOP_PROGRESS, applyLoopActivity, loopDayOf, type KidSchedule, type LoopDay, type LoopGrant, type LoopProgress } from './eventLoops';
import { petStage } from './hero';
import { battleRewards } from './monsters';
import { addCourage, choreReward, levelForXp } from './rewards';
import type { Difficulty, HeroClass, HeroGear, ItemTier, PetStage } from './types';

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
  /** Combine, equip, level up and shop each day like a keen kid (default true). Off = hoard everything. */
  readonly manageGear?: boolean;
  /** Gold multiplier on chores (0.5 = every chore mastered). Default 1. */
  readonly masteryMultiplier?: number;
  /** Starting courage (addKid starter wallet = 3). */
  readonly startingCourage?: number;
  /** Daily and weekly event loops on (the kid's chores are its whole schedule, so goals fit it). Default off. */
  readonly events?: boolean;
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
  readonly shards: number;
  readonly petStage: PetStage;
  readonly lifetimeChores: number;
  /** Cumulative gold earned from all sources (chores, courage overflow, battles). */
  readonly goldEarned: number;
  /** Cumulative gold spent on gear (shop and level-ups). */
  readonly goldSpent: number;
  /** Items found so far (chests + drops; not shop). */
  readonly itemsFound: number;
  readonly battlesWon: number;
  readonly battlesLost: number;
}

export interface SimulateResult {
  readonly days: readonly SimDay[];
  /** level -> first day (end of day) the hero was at that level or higher. */
  readonly levelReachedDay: Readonly<Record<number, number>>;
  /** First day every slot has an item of at least that tier equipped (null = not within `days`). */
  readonly gearSetDay: Readonly<Record<ItemTier, number | null>>;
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

/** A keen kid's daily gear routine: combine everything, equip the best, level up, then shop. */
function manageGear(start: GearState): { state: GearState; spent: number } {
  let state = start;
  let spent = 0;
  for (let guard = 0; guard < 500; guard += 1) {
    let changed = false;
    for (const slot of GEAR_SLOTS) {
      for (const tier of ITEM_TIERS) {
        const r = combineItems(state, slot, tier);
        if (r.ok) {
          state = r.state;
          changed = true;
        }
      }
      for (const tier of [...ITEM_TIERS].reverse()) {
        if (tier > state.gear[slot].tier && bagCount(state.bag, slot, tier) > 0) {
          const r = equipItem(state, slot, tier);
          if (r.ok) {
            state = r.state;
            changed = true;
          }
          break;
        }
      }
    }
    // Level the lowest slot first.
    const bySlotLevel = [...GEAR_SLOTS].sort((x, y) => state.gear[x].level - state.gear[y].level);
    for (const slot of bySlotLevel) {
      const r = levelUpSlot(state, slot);
      if (r.ok) {
        spent += state.gold - r.state.gold;
        state = r.state;
        changed = true;
        break;
      }
    }
    if (!changed && state.gold >= SHOP_PRICE) {
      // Buy for the slot with the lowest tier (then the fewest spares).
      const slot = [...GEAR_SLOTS].sort((x, y) => state.gear[x].tier - state.gear[y].tier || bagCount(state.bag, x, 1) - bagCount(state.bag, y, 1))[0];
      const r = slot ? buyCommonItem(state, slot) : null;
      if (r?.ok) {
        spent += SHOP_PRICE;
        state = r.state;
        changed = true;
      }
    }
    if (!changed) break;
  }
  return { state, spent };
}

/**
 * Economy simulation: one kid doing chores and battles every day, collecting chest and battle items,
 * and (when manageGear) combining, equipping, levelling and shopping like a keen kid.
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
  const keen = opts.manageGear ?? true;
  const memberId = `sim-${seed}`;
  const mult = opts.masteryMultiplier ?? 1;

  let xp = 0;
  let gold = 0;
  let stars = 0;
  let courage = opts.startingCourage ?? 3;
  let gearState: GearState = { gear: STARTER_GEAR, bag: EMPTY_BAG, gold: 0, shards: 0 };
  let itemsFound = 0;
  let lifetimeChores = 0;
  let goldEarned = 0;
  let goldSpent = 0;
  let battlesWon = 0;
  let battlesLost = 0;
  let choreIndex = 0;
  let battleIndex = 0;

  // Event loops: the sim starts on a Monday at the start of a season.
  let loopProgress: LoopProgress = EMPTY_LOOP_PROGRESS;
  let seasonOffset = 0;
  while (loopDayOf(2027, 1, 4 + 7 * seasonOffset).weekIndex % EVENT_LOOPS.weekly.length !== 0) seasonOffset += 1;
  const firstDay = loopDayOf(2027, 1, 4 + 7 * seasonOffset);
  const perDay = Math.ceil(choresPerDay);
  const schedule: KidSchedule = {
    chores: Array.from({ length: perDay }, (_, i) => ({ difficulty: clampDifficulty(1 + spread(avgDifficulty - 1, i)), schedule: { type: 'daily' as const } })),
    restDays: [],
  };
  const grant = (g: LoopGrant): void => {
    gold += g.gold;
    goldEarned += g.gold;
    gearState = { ...gearState, shards: gearState.shards + g.shards };
    for (const c of g.chests) {
      gearState = { ...receiveItem(gearState, { slot: c.slot, tier: c.tier }), shards: gearState.shards + c.shards };
      itemsFound += 1;
    }
  };
  const countEvent = (day: LoopDay, activity: { chore?: { difficulty: Difficulty; stars: number }; battleWon?: boolean }): void => {
    if (!opts.events) return;
    const r = applyLoopActivity({ loops: EVENT_LOOPS, switches: { daily: true, weekly: true }, progress: loopProgress, activity: { day, ...activity }, schedule, memberId, today: day });
    loopProgress = r.progress;
    r.grants.forEach(grant);
  };

  const out: SimDay[] = [];
  const levelReachedDay: Record<number, number> = { 1: 0 };
  const gearSetDay: Record<ItemTier, number | null> = { 1: null, 2: null, 3: null, 4: null, 5: null };

  for (let day = 1; day <= days; day += 1) {
    const [fy, fm, fd] = firstDay.dayId.split('-').map(Number) as [number, number, number];
    const loopDay = loopDayOf(fy, fm, fd + day - 1);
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
      const chest = choreChest(memberId, lifetimeChores);
      if (chest) {
        gearState = { ...receiveItem(gearState, chest.item), shards: gearState.shards + chest.shards };
        itemsFound += 1;
      }
      countEvent(loopDay, { chore: { difficulty: d, stars: r.stars } });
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
        { seed: battleSeed, hero: { level, heroClass, gear: gearState.gear, petStage: petStage(lifetimeChores) }, monster },
        policy,
      );
      const reward = battleRewards(monster, result.won);
      xp += reward.xp;
      gold += reward.gold;
      goldEarned += reward.gold;
      gearState = { ...gearState, shards: gearState.shards + reward.shards };
      const drop = battleDrop(battleSeed, monster, result.won);
      if (drop) {
        gearState = receiveItem(gearState, drop);
        itemsFound += 1;
      }
      if (result.won) {
        battlesWon += 1;
        countEvent(loopDay, { battleWon: true });
      } else battlesLost += 1;
    }

    // Gear
    if (keen) {
      const m = manageGear({ ...gearState, gold });
      gearState = m.state;
      gold = m.state.gold;
      goldSpent += m.spent;
    }

    const level = levelForXp(xp).level;
    for (let l = 2; l <= level; l += 1) if (levelReachedDay[l] === undefined) levelReachedDay[l] = day;
    for (const t of ITEM_TIERS) {
      if (gearSetDay[t] === null && GEAR_SLOTS.every((sl) => gearState.gear[sl].tier >= t)) gearSetDay[t] = day;
    }

    out.push({
      day,
      level,
      xp,
      gold,
      stars,
      courage,
      gear: gearState.gear,
      shards: gearState.shards,
      petStage: petStage(lifetimeChores),
      lifetimeChores,
      goldEarned,
      goldSpent,
      battlesWon,
      battlesLost,
      itemsFound,
    });
  }

  return { days: out, levelReachedDay, gearSetDay };
}
