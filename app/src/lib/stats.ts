// Pure helpers for the hero stats and gear pages. No React Native imports, so they are unit
// tested in plain Node.

import {
  STARTER_GEAR,
  TIER_NAMES,
  companionDamage,
  gearBonus,
  heroStats,
  levelCap,
  type GearPiece,
  type GearSlot,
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
  /** What gear adds, ready to show (e.g. "+12" or "+3%"), or null when gear adds nothing. */
  readonly fromGear: string | null;
  /** Read-aloud sentence. */
  readonly spoken: string;
}

const pct = (v: number): string => `${Math.round(v * 1000) / 10}%`;

/** The five stats a kid sees, with what gear adds. */
export function statRows(heroClass: HeroClass, level: number, gear: HeroGear): StatRow[] {
  const now = heroStats(level, heroClass, gear);
  const bare = heroStats(level, heroClass, STARTER_GEAR);
  const plus = (a: number, b: number): string | null => (a - b > 0 ? `+${a - b}` : null);
  const critGear = now.critChance - bare.critChance;
  return [
    { key: 'hp', icon: '❤️', label: 'Health', value: String(now.maxHp), fromGear: plus(now.maxHp, bare.maxHp), spoken: `Health ${now.maxHp}` },
    { key: 'attack', icon: '⚔️', label: 'Attack', value: String(now.attack), fromGear: plus(now.attack, bare.attack), spoken: `Attack ${now.attack}` },
    { key: 'defense', icon: '🛡️', label: 'Defense', value: String(now.defense), fromGear: plus(now.defense, bare.defense), spoken: `Defense ${now.defense}` },
    { key: 'skill', icon: '✨', label: 'Skill', value: String(now.skill), fromGear: plus(now.skill, bare.skill), spoken: `Skill power ${now.skill}` },
    {
      key: 'crit',
      icon: '🎯',
      label: 'Lucky hit',
      value: pct(now.critChance),
      fromGear: critGear > 0.0001 ? `+${pct(critGear)}` : null,
      spoken: `Lucky hit chance ${pct(now.critChance)}`,
    },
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

/** What a piece adds, e.g. "+7 attack" or "+3% lucky hits". Starter gear adds nothing. */
export function gearBonusLabel(slot: GearSlot, piece: GearPiece): string {
  const bonus = gearBonus(slot, piece);
  if (bonus === 0) return 'No bonus yet';
  switch (slot) {
    case 'weapon':
      return `+${bonus} attack`;
    case 'shield':
      return `+${bonus} defense`;
    case 'helmet':
    case 'chest':
      return `+${bonus} health`;
    case 'boots':
      return `+${pct(bonus)} lucky hits`;
    case 'charm':
      return `+${pct(bonus)} skill`;
  }
}

/** "Common, level 2 of 2" style line for a slot. */
export function pieceLine(piece: GearPiece): string {
  if (piece.tier === 0) return 'Starter';
  return `${TIER_NAMES[piece.tier]} · Lv ${Math.min(piece.level, levelCap(piece.tier))}/${levelCap(piece.tier)}`;
}

/** Pet line for the stats page. Eggs can't help in battle yet. */
export function petLine(stage: PetStage): string {
  return stage === 0 ? 'Still an egg. Keep doing quests to hatch it!' : `Helps once a battle for ${companionDamage(stage)} damage.`;
}
