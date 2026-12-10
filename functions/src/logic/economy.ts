// Battles, gear, stars and ad rewards as pure functions over HeroDoc. Rules come from the engine.
import {
  addCourage,
  battleRewards,
  checkBattleStart,
  checkGearPurchase,
  levelForXp,
  replayBattle,
  type BattleAction,
  type BattleStatus,
  type GearSlot,
  type HeroSnapshot,
  type MonsterDef,
  type PlayableHeroClass,
} from '@chore-legends/engine';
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
  readonly rewards: { readonly xp: number; readonly gold: number };
}

/**
 * Re-run the battle with the stored snapshot and grade it. Shards are not used in 2.0.0 and are dropped.
 * Throws the engine's BattleError for an illegal action list (the handler maps it to invalid-argument).
 */
export function settleBattle(seed: number, snapshot: HeroSnapshot, monster: MonsterDef, actions: readonly BattleAction[]): BattleSettlement {
  const replay = replayBattle(seed, snapshot, monster, actions);
  const won = replay.won;
  const r = battleRewards(monster, won);
  return { won, status: won ? 'won' : 'lost', turns: replay.turns, rewards: { xp: r.xp, gold: r.gold } };
}

export function applyXpGold(hero: HeroDoc, xp: number, gold: number): HeroDoc {
  const total = hero.xp + xp;
  return { ...hero, xp: total, level: levelForXp(total).level, gold: hero.gold + gold };
}

export type GearOutcome =
  | { readonly ok: true; readonly hero: HeroDoc; readonly price: number; readonly delta: WalletDelta }
  | { readonly ok: false; readonly reason: 'invalid-slot' | 'invalid-tier' | 'already-owned' | 'tier-out-of-order' | 'not-enough-gold' };

export function buyGearFor(hero: HeroDoc, slot: GearSlot, tier: 1 | 2 | 3): GearOutcome {
  const check = checkGearPurchase(hero.gear, slot, tier, hero.gold);
  if (!check.ok) return { ok: false, reason: check.reason };
  return {
    ok: true,
    price: check.price,
    hero: { ...hero, gold: hero.gold - check.price, gear: { ...hero.gear, [slot]: tier } },
    delta: { xp: 0, gold: -check.price, stars: 0, courage: 0 },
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
