// Battle sprites: transparent cutouts of the monster, mini boss, boss and hero portraits
// (tools/art/make_sprites.py). Anything without a sprite shows its framed portrait instead.

import { STORY, type Gender, type HeroClass } from '@chore-legends/engine';
import type { ImageSourcePropType } from 'react-native';

import { GROWN_UP_SPRITES } from './grownUpArt';
import { heroArtStage, type HeroArtKey } from './heroArt';
import { HERO_SPRITES } from './heroSprites';
import { BOSS_SPRITES, MINI_BOSS_SPRITES, MONSTER_SPRITES } from './monsterArt';

/** The cut-out sprite for a battle monster id (pack id, or map-<island>-<stop> for island villains). */
export function monsterSprite(id: string): ImageSourcePropType | undefined {
  const own = MONSTER_SPRITES[id];
  if (own !== undefined) return own;
  if (!id.startsWith('map-')) return undefined;
  for (const isl of STORY.islands) {
    const prefix = `map-${isl.id}-`;
    if (!id.startsWith(prefix)) continue;
    const stop = isl.stops.find((s) => s.id === id.slice(prefix.length));
    if (stop?.kind === 'boss') return BOSS_SPRITES[isl.id];
    if (stop?.kind === 'mini-boss') return MINI_BOSS_SPRITES[`${isl.id}:${stop.id}`];
  }
  return undefined;
}

/** The island a battle monster id belongs to, when the id says (island villains only). */
export function islandOfMonster(id: string): string | null {
  if (!id.startsWith('map-')) return null;
  return STORY.islands.find((i) => id.startsWith(`map-${i.id}-`))?.id ?? null;
}

export function heroSprite(heroClass: HeroClass, gender: Gender, level: number, grownUp = false): ImageSourcePropType | undefined {
  const key: HeroArtKey = `${heroClass}_${gender}_${heroArtStage(level)}`;
  return (grownUp ? GROWN_UP_SPRITES[key] : undefined) ?? HERO_SPRITES[key];
}
