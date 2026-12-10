// Hero portraits: app/assets/heroes/{class}_{gender}_{stage}.webp, built from Brad's original
// 1.x art by tools/art/build_hero_art.py (768 px, WebP). Stage 0 = base look, 1 = armored,
// 2 = fully equipped. Metro needs static require() calls, so every file is listed here.

import type { Gender, GearSlot, GearTier, HeroClass, PetStage } from '@chore-legends/engine';
import type { ImageSourcePropType } from 'react-native';

export type HeroArtKey = `${HeroClass}_${Gender}_${number}`;

export const HERO_IMAGES: Partial<Record<HeroArtKey, ImageSourcePropType>> = {
  knight_boy_0: require('../../assets/heroes/knight_boy_0.webp'),
  knight_boy_1: require('../../assets/heroes/knight_boy_1.webp'),
  knight_boy_2: require('../../assets/heroes/knight_boy_2.webp'),
  knight_girl_0: require('../../assets/heroes/knight_girl_0.webp'),
  knight_girl_1: require('../../assets/heroes/knight_girl_1.webp'),
  knight_girl_2: require('../../assets/heroes/knight_girl_2.webp'),
  mage_boy_0: require('../../assets/heroes/mage_boy_0.webp'),
  mage_boy_1: require('../../assets/heroes/mage_boy_1.webp'),
  mage_boy_2: require('../../assets/heroes/mage_boy_2.webp'),
  mage_girl_0: require('../../assets/heroes/mage_girl_0.webp'),
  mage_girl_1: require('../../assets/heroes/mage_girl_1.webp'),
  mage_girl_2: require('../../assets/heroes/mage_girl_2.webp'),
  ranger_boy_0: require('../../assets/heroes/ranger_boy_0.webp'),
  ranger_boy_1: require('../../assets/heroes/ranger_boy_1.webp'),
  ranger_boy_2: require('../../assets/heroes/ranger_boy_2.webp'),
  ranger_girl_0: require('../../assets/heroes/ranger_girl_0.webp'),
  ranger_girl_1: require('../../assets/heroes/ranger_girl_1.webp'),
  ranger_girl_2: require('../../assets/heroes/ranger_girl_2.webp'),
  rogue_boy_0: require('../../assets/heroes/rogue_boy_0.webp'),
  rogue_boy_1: require('../../assets/heroes/rogue_boy_1.webp'),
  rogue_boy_2: require('../../assets/heroes/rogue_boy_2.webp'),
  rogue_girl_0: require('../../assets/heroes/rogue_girl_0.webp'),
  rogue_girl_1: require('../../assets/heroes/rogue_girl_1.webp'),
  rogue_girl_2: require('../../assets/heroes/rogue_girl_2.webp'),
  healer_boy_0: require('../../assets/heroes/healer_boy_0.webp'),
  healer_boy_1: require('../../assets/heroes/healer_boy_1.webp'),
  healer_boy_2: require('../../assets/heroes/healer_boy_2.webp'),
  healer_girl_0: require('../../assets/heroes/healer_girl_0.webp'),
  healer_girl_1: require('../../assets/heroes/healer_girl_1.webp'),
  healer_girl_2: require('../../assets/heroes/healer_girl_2.webp'),
};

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
