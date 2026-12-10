/** Chore difficulty, 1 (tiny) to 5 (big job). */
export type Difficulty = 1 | 2 | 3 | 4 | 5;

/** Hero classes. All five are playable from 2.0. */
export type HeroClass = 'knight' | 'mage' | 'ranger' | 'rogue' | 'healer';

/** Classes a kid can pick. Kept as its own name for callers; equals HeroClass since 2.0. */
export type PlayableHeroClass = HeroClass;

export type Gender = 'boy' | 'girl';

export type AgeBand = '5-6' | '7-9' | '10-12';

export type GearSlot = 'helmet' | 'weapon' | 'shield' | 'chest' | 'boots' | 'charm';

/** Item tiers: 1 Common, 2 Uncommon, 3 Rare, 4 Epic, 5 Legendary. */
export type ItemTier = 1 | 2 | 3 | 4 | 5;

/** Tier of what is equipped in a slot: 0 = starter gear (nothing found yet), 1-5 = an item. */
export type GearTier = 0 | ItemTier;

/** What is equipped in one slot. `level` belongs to the slot and stays when a better item is equipped. */
export interface GearPiece {
  readonly tier: GearTier;
  /** 1-10. Only levels up to levelCap(tier) count (see gear.ts). */
  readonly level: number;
}

/** Equipped gear, one piece per slot. */
export type HeroGear = Readonly<Record<GearSlot, GearPiece>>;

/** Spare (unequipped) items: per slot, counts for tiers 1-5 (index 0 = tier 1). */
export type GearBag = Readonly<Record<GearSlot, readonly [number, number, number, number, number]>>;

/** Pet stage: 0 egg, 1 hatchling, 2 companion, 3 guardian. */
export type PetStage = 0 | 1 | 2 | 3;

/** Monster difficulty tier, 1-5 (= chapter number). */
export type MonsterTier = 1 | 2 | 3 | 4 | 5;

/** A kid's currencies. Integers, never negative. */
export interface Wallet {
  readonly xp: number;
  readonly gold: number;
  readonly stars: number;
  readonly courage: number;
}

/** 0 = Sunday ... 6 = Saturday (same as JS Date#getDay). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface ChoreSchedule {
  readonly type: 'daily' | 'weekly' | 'once';
  /**
   * daily: the weekdays it is due (omit = every day).
   * weekly: suggested weekday(s); it is due once per ISO week.
   * once: unused.
   */
  readonly days?: readonly Weekday[];
}
