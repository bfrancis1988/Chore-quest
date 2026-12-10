// Pure helpers for the hero stats page: what each stat is, how much comes from gear, and what
// each gear piece adds. No React Native imports, so it is unit tested in plain Node.

import {
  GEAR_BONUSES,
  STARTER_GEAR,
  companionDamage,
  heroStats,
  type GearSlot,
  type GearTier,
  type HeroClass,
  type HeroGear,
  type PetStage,
} from '@chore-legends/engine';

export interface StatRow {
  readonly key: 'hp' | 'attack' | 'defense' | 'skill' | 'crit';
  readonly icon: string;
  readonly label: string;
  /** Display value, e.g. "198" or "25%". */
  readonly value: string;
  /** How much of the value gear adds (0 when none). Not shown for crit. */
  readonly fromGear: number;
  /** Read-aloud sentence. */
  readonly spoken: string;
}

/** The five stats a kid sees, with the part that comes from gear. */
export function statRows(heroClass: HeroClass, level: number, gear: HeroGear): StatRow[] {
  const now = heroStats(level, heroClass, gear);
  const bare = heroStats(level, heroClass, STARTER_GEAR);
  const crit = `${Math.round(now.critChance * 100)}%`;
  return [
    { key: 'hp', icon: '❤️', label: 'Health', value: String(now.maxHp), fromGear: now.maxHp - bare.maxHp, spoken: `Health ${now.maxHp}` },
    { key: 'attack', icon: '⚔️', label: 'Attack', value: String(now.attack), fromGear: now.attack - bare.attack, spoken: `Attack ${now.attack}` },
    { key: 'defense', icon: '🛡️', label: 'Defense', value: String(now.defense), fromGear: now.defense - bare.defense, spoken: `Defense ${now.defense}` },
    { key: 'skill', icon: '✨', label: 'Skill', value: String(now.skill), fromGear: now.skill - bare.skill, spoken: `Skill power ${now.skill}` },
    { key: 'crit', icon: '🎯', label: 'Lucky hit', value: crit, fromGear: 0, spoken: `Lucky hit chance ${crit}` },
  ];
}

/** One line on what makes the class special, in kid words. */
export function classPower(heroClass: HeroClass, level: number, gear: HeroGear): string {
  switch (heroClass) {
    case 'knight':
      return 'Knight power: extra health and a tough shield.';
    case 'mage':
      return 'Mage power: the strongest magic skill.';
    case 'ranger':
      return 'Ranger power: sharp arrows and more lucky hits.';
    case 'rogue':
      return 'Rogue power: the most lucky hits of any hero.';
    case 'healer':
      return `Healer power: your skill also heals you ${heroStats(level, heroClass, gear).skillHeal} health.`;
  }
}

/** What a gear piece adds, e.g. "+7 attack". Starter gear adds nothing. */
export function gearBonusLabel(slot: GearSlot, tier: GearTier): string {
  const bonus = GEAR_BONUSES[slot][tier];
  if (bonus === 0) return 'Starter gear';
  switch (slot) {
    case 'weapon':
      return `+${bonus} attack`;
    case 'armor':
      return `+${bonus} defense`;
    case 'helm':
      return `+${bonus} health`;
    case 'charm':
      return `+${Math.round(bonus * 100)}% skill`;
  }
}

/** Filled and empty stars for a gear tier (0-3), e.g. "★★☆". */
export function tierStars(tier: GearTier): string {
  return '★'.repeat(tier) + '☆'.repeat(3 - tier);
}

/** Pet line for the stats page. Eggs can't help in battle yet. */
export function petLine(stage: PetStage): string {
  return stage === 0 ? 'Still an egg. Keep doing quests to hatch it!' : `Helps once a battle for ${companionDamage(stage)} damage.`;
}
