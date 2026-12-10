import { CORE_PACK } from './content/pack.generated';
import type { BuyableGearTier, GearSlot, GearTier, HeroClass, HeroGear, PetStage, PlayableHeroClass } from './types';

export const HERO_CLASSES: readonly HeroClass[] = ['knight', 'mage', 'ranger', 'rogue', 'healer'];
/** Classes a kid can pick: all five since 2.0. */
export const PLAYABLE_CLASSES: readonly PlayableHeroClass[] = HERO_CLASSES;

export function isPlayableClass(value: unknown): value is PlayableHeroClass {
  return typeof value === 'string' && (HERO_CLASSES as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Gear
// ---------------------------------------------------------------------------

export const GEAR_SLOTS: readonly GearSlot[] = ['weapon', 'armor', 'helm', 'charm'];
export const STARTER_GEAR: HeroGear = { weapon: 0, armor: 0, helm: 0, charm: 0 };

/** Gold per slot per tier. */
export const GEAR_PRICES: Readonly<Record<BuyableGearTier, number>> = { 1: 150, 2: 400, 3: 900 };

/** 4 slots x (150 + 400 + 900) = 5,800 Gold. */
export const FULL_GEAR_SET_COST: number = GEAR_SLOTS.length * (GEAR_PRICES[1] + GEAR_PRICES[2] + GEAR_PRICES[3]);

/** Bonus by tier (index 0 = starter). */
export const GEAR_BONUSES = {
  /** + attack */
  weapon: [0, 3, 7, 12],
  /** + defense */
  armor: [0, 2, 5, 9],
  /** + max hp */
  helm: [0, 10, 25, 45],
  /** + skill damage, as a fraction (0.05 = +5%) */
  charm: [0, 0.05, 0.1, 0.15],
} as const satisfies Record<GearSlot, readonly [number, number, number, number]>;

export function isGearTier(value: unknown): value is GearTier {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

export function isGearSlot(value: unknown): value is GearSlot {
  return value === 'weapon' || value === 'armor' || value === 'helm' || value === 'charm';
}

export type GearPurchaseCheck =
  | { readonly ok: true; readonly price: number }
  | { readonly ok: false; readonly reason: 'invalid-slot' | 'invalid-tier' | 'already-owned' | 'tier-out-of-order' | 'not-enough-gold'; readonly price: number | null };

/** Detailed purchase check. Tiers must be bought in order (current + 1), one at a time. */
export function checkGearPurchase(heroGear: HeroGear, slot: GearSlot, tier: number, gold: number): GearPurchaseCheck {
  if (!isGearSlot(slot)) return { ok: false, reason: 'invalid-slot', price: null };
  if (tier !== 1 && tier !== 2 && tier !== 3) return { ok: false, reason: 'invalid-tier', price: null };
  const price = GEAR_PRICES[tier];
  const current = heroGear[slot];
  if (current >= tier) return { ok: false, reason: 'already-owned', price };
  if (tier !== current + 1) return { ok: false, reason: 'tier-out-of-order', price };
  if (!Number.isFinite(gold) || gold < price) return { ok: false, reason: 'not-enough-gold', price };
  return { ok: true, price };
}

/** True when `tier` is the next tier for `slot` and the hero has enough gold. */
export function canBuyGear(heroGear: HeroGear, slot: GearSlot, tier: number, gold: number): boolean {
  return checkGearPurchase(heroGear, slot, tier, gold).ok;
}

/** True when every slot is tier 3. */
export function hasFullGear(gear: HeroGear): boolean {
  return GEAR_SLOTS.every((s) => gear[s] === 3);
}

// ---------------------------------------------------------------------------
// Hero stats
// ---------------------------------------------------------------------------

export interface HeroStats {
  readonly maxHp: number;
  readonly attack: number;
  readonly defense: number;
  /** Skill attack power (before the monster's defense). */
  readonly skill: number;
  /** Chance a strike or skill is a critical hit (double damage). */
  readonly critChance: number;
  /** HP the hero gets back each time they use their skill (healer only; 0 for others). */
  readonly skillHeal: number;
}

export const BASE_CRIT_CHANCE = 0.1;
export const RANGER_CRIT_CHANCE = 0.15;
export const ROGUE_CRIT_CHANCE = 0.25;
/** Healer skill heals this share of max HP. */
export const HEALER_SKILL_HEAL = 0.2;
/** Skill hits for 1.8x attack before class/charm bonuses. */
export const SKILL_ATTACK_MULTIPLIER = 1.8;

/**
 * Hero stats for a level, class and gear.
 * - base: maxHp 60 + 12L, attack 6 + 3L, defense 2 + L
 * - gear is added to base, then class bonuses apply:
 *   knight +20% maxHp and +2 defense; ranger +10% attack and 15% crit; mage +15% skill damage;
 *   rogue 25% crit; healer +10% maxHp and the skill heals 20% of maxHp
 * - skill = round(attack x 1.8 x (1 + mage 0.15 + charm bonus))
 */
export function heroStats(level: number, heroClass: HeroClass, gear: HeroGear = STARTER_GEAR): HeroStats {
  if (!Number.isInteger(level) || level < 1) throw new RangeError(`level must be an integer >= 1, got ${String(level)}`);
  for (const s of GEAR_SLOTS) {
    if (!isGearTier(gear[s])) throw new RangeError(`gear.${s} must be 0-3, got ${String(gear[s])}`);
  }
  let maxHp = 60 + 12 * level + GEAR_BONUSES.helm[gear.helm];
  let attack = 6 + 3 * level + GEAR_BONUSES.weapon[gear.weapon];
  let defense = 2 + level + GEAR_BONUSES.armor[gear.armor];
  let skillBonus = GEAR_BONUSES.charm[gear.charm];
  let critChance = BASE_CRIT_CHANCE;

  switch (heroClass) {
    case 'knight':
      maxHp = Math.round(maxHp * 1.2);
      defense += 2;
      break;
    case 'mage':
      skillBonus += 0.15;
      break;
    case 'ranger':
      attack = Math.round(attack * 1.1);
      critChance = RANGER_CRIT_CHANCE;
      break;
    case 'rogue':
      critChance = ROGUE_CRIT_CHANCE;
      break;
    case 'healer':
      maxHp = Math.round(maxHp * 1.1);
      break;
  }

  const skill = Math.round(attack * SKILL_ATTACK_MULTIPLIER * (1 + skillBonus));
  const skillHeal = heroClass === 'healer' ? Math.round(maxHp * HEALER_SKILL_HEAL) : 0;
  return { maxHp, attack, defense, skill, critChance, skillHeal };
}

// ---------------------------------------------------------------------------
// Pet
// ---------------------------------------------------------------------------

/** Lifetime approved chores needed for each pet stage. */
export const PET_STAGE_THRESHOLDS: Readonly<Record<PetStage, number>> = { 0: 0, 1: 25, 2: 75, 3: 150 };
/** Pet stage names, from the content pack. */
export const PET_STAGE_NAMES: Readonly<Record<PetStage, string>> = {
  0: CORE_PACK.pets[0]?.name ?? 'Egg',
  1: CORE_PACK.pets[1]?.name ?? 'Hatchling',
  2: CORE_PACK.pets[2]?.name ?? 'Companion',
  3: CORE_PACK.pets[3]?.name ?? 'Guardian',
};

/** Pet stage emoji (placeholder art), from the content pack. */
export function petEmoji(stage: PetStage): string {
  return CORE_PACK.pets[stage]?.emoji ?? '🥚';
}

/** Gear display name by slot and tier (0 = starter), from the content pack. */
export function gearName(slot: GearSlot, tier: GearTier): string {
  return CORE_PACK.gear[slot][tier]?.name ?? `${slot} ${tier}`;
}

/** Gear icon (placeholder art) by slot and tier, from the content pack. */
export function gearIcon(slot: GearSlot, tier: GearTier): string {
  return CORE_PACK.gear[slot][tier]?.icon ?? '❔';
}

/** 0 egg, 1 hatchling (>= 25), 2 companion (>= 75), 3 guardian (>= 150). Never goes down. */
export function petStage(lifetimeApprovedChores: number): PetStage {
  const n = Number.isFinite(lifetimeApprovedChores) ? lifetimeApprovedChores : 0;
  if (n >= PET_STAGE_THRESHOLDS[3]) return 3;
  if (n >= PET_STAGE_THRESHOLDS[2]) return 2;
  if (n >= PET_STAGE_THRESHOLDS[1]) return 1;
  return 0;
}

/** Companion move damage: 4 + 3 x stage (ignores monster defense, never crits). */
export function companionDamage(stage: PetStage): number {
  return 4 + 3 * stage;
}
