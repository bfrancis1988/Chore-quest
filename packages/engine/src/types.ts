/** Chore difficulty, 1 (tiny) to 5 (big job). */
export type Difficulty = 1 | 2 | 3 | 4 | 5;

/** Hero classes. 'rogue' and 'healer' are reserved for later chapters: typed, but locked. */
export type HeroClass = 'knight' | 'mage' | 'ranger' | 'rogue' | 'healer';

/** Classes a kid can pick today. */
export type PlayableHeroClass = 'knight' | 'mage' | 'ranger';

export type Gender = 'boy' | 'girl';

export type AgeBand = '5-6' | '7-9' | '10-12';

export type GearSlot = 'weapon' | 'armor' | 'helm' | 'charm';

/** 0 = starter gear (free), 1-3 = bought upgrades. */
export type GearTier = 0 | 1 | 2 | 3;

/** Purchasable gear tier. */
export type BuyableGearTier = 1 | 2 | 3;

/** Current tier per slot. */
export type HeroGear = Readonly<Record<GearSlot, GearTier>>;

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
