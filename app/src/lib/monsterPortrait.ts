// Which painted portrait (if any) shows for a monster. Battles name monsters by pack id, or
// `map-<islandId>-<stopId>` for an island's mini bosses and boss (engine stopFight).
import { STORY } from '@chore-legends/engine';
import type { ImageSourcePropType } from 'react-native';
import { BOSS_IMAGES } from './mapArt';
import { MINI_BOSS_IMAGES, MONSTER_IMAGES } from './monsterArt';

/** The portrait for a battle monster id, or undefined when it has none yet (show its emoji). */
export function monsterPortrait(id: string): ImageSourcePropType | undefined {
  const own = MONSTER_IMAGES[id];
  if (own !== undefined) return own;
  if (!id.startsWith('map-')) return undefined;
  for (const isl of STORY.islands) {
    const prefix = `map-${isl.id}-`;
    if (!id.startsWith(prefix)) continue;
    const stop = isl.stops.find((s) => s.id === id.slice(prefix.length));
    if (stop?.kind === 'boss') return BOSS_IMAGES[isl.id];
    if (stop?.kind === 'mini-boss') return MINI_BOSS_IMAGES[`${isl.id}:${stop.id}`];
  }
  return undefined;
}
