// Battles, gear, stars and ad rewards as pure functions over HeroDoc. Rules come from the engine.
import {
  addCourage,
  battleDrop,
  battleRewards,
  buyCommonItem,
  checkBattleStart,
  combineItems,
  equipItem,
  levelForXp,
  levelUpSlot,
  receiveItem,
  replayBattle,
  salvageItems,
  type BattleAction,
  type BattleStatus,
  type GearFailure,
  type GearSlot,
  type GearState,
  type HeroSnapshot,
  type ItemDrop,
  type ItemTier,
  type MonsterDef,
  type PlayableHeroClass,
} from '@chore-legends/engine';
import type { GearActionKind } from '../inputs';
import type { HeroDoc } from '../model';
import type { WalletDelta } from './approval';

export function heroSnapshot(hero: HeroDoc, heroClass: PlayableHeroClass): HeroSnapshot {
  return { level: levelForXp(hero.xp).level, heroClass, gear: hero.gear, petStage: hero.petStage };
}

export type StartBattleOutcome =
  | { readonly ok: true; readonly hero: HeroDoc; readonly delta: WalletDelta; readonly usesPatrol: boolean }
  | { readonly ok: false; readonly reason: 'patrol-used-today' | 'not-enough-courage' };

/** Spend the daily Patrol or 1 Courage (engine checkBattleStart). `today` = localDayId in the family time zone. */
export function startBattleFor(hero: HeroDoc, today: string, patrol: boolean): StartBattleOutcome {
  const check = checkBattleStart(hero, today, patrol);
  if (!check.ok) return { ok: false, reason: check.reason };
  return {
    ok: true,
    usesPatrol: check.usesPatrol,
    hero: {
      ...hero,
      courage: hero.courage - check.courageCost,
      lastPatrolDay: check.usesPatrol ? today : hero.lastPatrolDay,
    },
    delta: { xp: 0, gold: 0, stars: 0, courage: -check.courageCost },
  };
}

export interface BattleSettlement {
  readonly won: boolean;
  /** 'won' | 'lost'. A replay that ends still open counts as lost. */
  readonly status: Exclude<BattleStatus, 'open'>;
  readonly turns: number;
  readonly rewards: { readonly xp: number; readonly gold: number; readonly shards: number };
  /** Item found on a win (bosses always, regular monsters sometimes), else null. */
  readonly drop: ItemDrop | null;
}

/**
 * Re-run the battle with the stored snapshot and grade it, with the item drop from the battle seed.
 * Throws the engine's BattleError for an illegal action list (the handler maps it to invalid-argument).
 */
export function settleBattle(seed: number, snapshot: HeroSnapshot, monster: MonsterDef, actions: readonly BattleAction[]): BattleSettlement {
  const replay = replayBattle(seed, snapshot, monster, actions);
  const won = replay.won;
  const r = battleRewards(monster, won);
  return {
    won,
    status: won ? 'won' : 'lost',
    turns: replay.turns,
    rewards: { xp: r.xp, gold: r.gold, shards: r.shards },
    drop: battleDrop(seed, monster, won),
  };
}

function gearState(hero: HeroDoc): GearState {
  return { gear: hero.gear, bag: hero.bag, gold: hero.gold, shards: hero.shards };
}

function withGearState(hero: HeroDoc, s: GearState): HeroDoc {
  return { ...hero, gear: s.gear, bag: s.bag, gold: s.gold, shards: s.shards };
}

/** Add shards and an item (auto-equipped when better) to a hero: battle wins and chore chests. */
export function grantLoot(hero: HeroDoc, shards: number, item: ItemDrop | null): HeroDoc {
  let s = gearState(hero);
  s = { ...s, shards: s.shards + shards };
  if (item) s = receiveItem(s, item);
  return withGearState(hero, s);
}

export function applyXpGold(hero: HeroDoc, xp: number, gold: number): HeroDoc {
  const total = hero.xp + xp;
  return { ...hero, xp: total, level: levelForXp(total).level, gold: hero.gold + gold };
}

export type GearOutcome =
  | { readonly ok: true; readonly hero: HeroDoc; readonly delta: WalletDelta; readonly shardsDelta: number }
  | { readonly ok: false; readonly reason: GearFailure | 'missing-tier' };

/** One gear action (engine rules): buy a Common item, equip, combine 3 into 1, level up a slot, salvage. */
export function gearActionFor(hero: HeroDoc, action: GearActionKind, slot: GearSlot, tier: ItemTier | null, count: number): GearOutcome {
  const s = gearState(hero);
  if ((action === 'equip' || action === 'combine' || action === 'salvage') && tier === null) return { ok: false, reason: 'missing-tier' };
  const r =
    action === 'buy'
      ? buyCommonItem(s, slot)
      : action === 'levelUp'
        ? levelUpSlot(s, slot)
        : action === 'equip'
          ? equipItem(s, slot, tier as ItemTier)
          : action === 'combine'
            ? combineItems(s, slot, tier as ItemTier)
            : salvageItems(s, slot, tier as ItemTier, count);
  if (!r.ok) return { ok: false, reason: r.reason };
  return {
    ok: true,
    hero: withGearState(hero, r.state),
    delta: { xp: 0, gold: r.state.gold - hero.gold, stars: 0, courage: 0 },
    shardsDelta: r.state.shards - hero.shards,
  };
}

export type StarsOutcome =
  | { readonly ok: true; readonly hero: HeroDoc; readonly delta: WalletDelta }
  | { readonly ok: false; readonly reason: 'not-enough-stars' };

export function spendStars(hero: HeroDoc, cost: number): StarsOutcome {
  if (!Number.isInteger(cost) || cost < 0) throw new RangeError(`bad star cost ${String(cost)}`);
  if (hero.stars < cost) return { ok: false, reason: 'not-enough-stars' };
  return { ok: true, hero: { ...hero, stars: hero.stars - cost }, delta: { xp: 0, gold: 0, stars: -cost, courage: 0 } };
}

export function refundStars(hero: HeroDoc, amount: number): { readonly hero: HeroDoc; readonly delta: WalletDelta } {
  return { hero: { ...hero, stars: hero.stars + amount }, delta: { xp: 0, gold: 0, stars: amount, courage: 0 } };
}

/** +amount Courage respecting the cap; overflow becomes Gold (engine addCourage). Used for the ad reward. */
export function grantCourage(hero: HeroDoc, amount: number): { readonly hero: HeroDoc; readonly delta: WalletDelta } {
  const c = addCourage(hero.courage, amount);
  return {
    hero: { ...hero, courage: c.courage, gold: hero.gold + c.overflowGold },
    delta: { xp: 0, gold: c.overflowGold, stars: 0, courage: c.courage - hero.courage },
  };
}
