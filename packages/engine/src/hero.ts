import { CORE_PACK } from './content/pack.generated';
import { STARTER_GEAR, assertGear, gearBonus } from './gear';
import type { GearSlot, GearTier, HeroClass, HeroGear, PetStage, PlayableHeroClass } from './types';

export const HERO_CLASSES: readonly HeroClass[] = ['knight', 'mage', 'ranger', 'rogue', 'healer'];
/** Classes a kid can pick: all five since 2.0. */
export const PLAYABLE_CLASSES: readonly PlayableHeroClass[] = HERO_CLASSES;

export function isPlayableClass(value: unknown): value is PlayableHeroClass {
  return typeof value === 'string' && (HERO_CLASSES as readonly string[]).includes(value);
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
 * - gear (gear.ts): weapon +attack, shield +defense, chest and helmet +maxHp, boots +crit, charm +skill
 * - then class bonuses: knight +20% maxHp and +2 defense; ranger +10% attack and 15% crit;
 *   mage +15% skill damage; rogue 25% crit; healer +10% maxHp and the skill heals 20% of maxHp
 * - skill = round(attack x 1.8 x (1 + mage 0.15 + charm bonus))
 */
export function heroStats(level: number, heroClass: HeroClass, gear: HeroGear = STARTER_GEAR): HeroStats {
  if (!Number.isInteger(level) || level < 1) throw new RangeError(`level must be an integer >= 1, got ${String(level)}`);
  assertGear(gear);
  let maxHp = 60 + 12 * level + gearBonus('chest', gear.chest) + gearBonus('helmet', gear.helmet);
  let attack = 6 + 3 * level + gearBonus('weapon', gear.weapon);
  let defense = 2 + level + gearBonus('shield', gear.shield);
  let skillBonus = gearBonus('charm', gear.charm);
  let critChance = BASE_CRIT_CHANCE;
  const bootsCrit = gearBonus('boots', gear.boots);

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

  critChance = Math.round((critChance + bootsCrit) * 1000) / 1000;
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
