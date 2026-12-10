// Hero art slots. Final art goes in app/assets/heroes/{class}_{gender}_{stage}.png (CONTRACT "Art").
// Until it exists we use emoji placeholders. To wire a file in, add an entry to HERO_IMAGES:
//   'knight_boy_0': require('../../assets/heroes/knight_boy_0.png'),
// (Metro needs static require() calls, so files cannot be looked up by name at runtime.)

import type { Gender, GearSlot, GearTier, HeroClass, PetStage } from '@chore-legends/engine';
import type { ImageSourcePropType } from 'react-native';

export type HeroArtKey = `${HeroClass}_${Gender}_${number}`;

export const HERO_IMAGES: Partial<Record<HeroArtKey, ImageSourcePropType>> = {};

/** Art stage from hero level: 0 (1-9), 1 (10-19), 2 (20+). */
export function heroArtStage(level: number): number {
  if (level >= 20) return 2;
  if (level >= 10) return 1;
  return 0;
}

export function heroImage(heroClass: HeroClass, gender: Gender, level: number): ImageSourcePropType | undefined {
  return HERO_IMAGES[`${heroClass}_${gender}_${heroArtStage(level)}`];
}

const FACE: Record<HeroClass, Record<Gender, string>> = {
  knight: { boy: '🤴', girl: '👸' },
  mage: { boy: '🧙‍♂️', girl: '🧙‍♀️' },
  ranger: { boy: '🧝‍♂️', girl: '🧝‍♀️' },
  rogue: { boy: '🥷', girl: '🥷' },
  healer: { boy: '🧑‍⚕️', girl: '👩‍⚕️' },
};

export function heroFace(heroClass: HeroClass, gender: Gender): string {
  return FACE[heroClass][gender];
}

export const CLASS_LABEL: Record<HeroClass, string> = {
  knight: 'Knight',
  mage: 'Mage',
  ranger: 'Ranger',
  rogue: 'Rogue',
  healer: 'Healer',
};

/** Placeholder gear icons by slot and tier (index 0 = starter). */
export const GEAR_ICONS: Record<GearSlot, readonly [string, string, string, string]> = {
  weapon: ['🪵', '🗡️', '⚔️', '🔱'],
  armor: ['👕', '🦺', '🛡️', '🏰'],
  helm: ['🧢', '⛑️', '🪖', '👑'],
  charm: ['🍀', '📿', '💎', '🔮'],
};

export const GEAR_NAMES: Record<GearSlot, readonly [string, string, string, string]> = {
  weapon: ['Stick', 'Bronze Sword', 'Twin Blades', 'Storm Trident'],
  armor: ['Tunic', 'Padded Vest', 'Knight Shield', 'Castle Plate'],
  helm: ['Cap', 'Iron Helm', 'Guard Helm', 'Royal Crown'],
  charm: ['Lucky Clover', 'Bead Charm', 'Gem Charm', 'Crystal Orb'],
};

export const SLOT_LABEL: Record<GearSlot, string> = {
  weapon: 'Weapon',
  armor: 'Armor',
  helm: 'Helm',
  charm: 'Charm',
};

export function gearIcon(slot: GearSlot, tier: GearTier): string {
  return GEAR_ICONS[slot][tier];
}

export const PET_EMOJI: Record<PetStage, string> = { 0: '🥚', 1: '🐣', 2: '🐲', 3: '🐉' };
