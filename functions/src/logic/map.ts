// Island map rules for the server: which battles a kid may start, what a won stop pays, and the sea gate.
// The map rules themselves (trail order, sail, ship) live in the engine (map.ts).
import {
  clearStop,
  isStopCleared,
  islandTier,
  seaNumber,
  stopAccess,
  stopFight,
  type MapProgress,
  type MonsterDef,
  type StoryPack,
} from '@chore-legends/engine';

/** Extra Monster Shards the first time a fight stop is won: 1 + the island's tier. */
export function firstClearShards(story: StoryPack, island: string): number {
  return 1 + islandTier(story, island);
}

export type SeaGate = 'ok' | 'sea-not-out' | 'family-pass-required';

/**
 * Seas reuse the chapter switches: config/app.currentChapter is the last sea that is out,
 * and seas after the first need the Family Pass (as chapters after the first did).
 */
export function seaGate(sea: number, currentChapter: number, premium: boolean): SeaGate {
  if (sea > currentChapter) return 'sea-not-out';
  if (sea > 1 && !premium) return 'family-pass-required';
  return 'ok';
}

export type MapBattleCheck =
  | { readonly ok: true; readonly monster: MonsterDef; readonly sea: number }
  | { readonly ok: false; readonly reason: 'no-stop' | 'no-fight' | 'locked' | 'island-ahead' };

/** May this kid start a battle at this stop? Returns the stop's monster when they may. */
export function mapBattleCheck(story: StoryPack, progress: MapProgress, island: string, stop: string): MapBattleCheck {
  const access = stopAccess(story, progress, island, stop);
  if (access !== 'ok') return { ok: false, reason: access };
  const monster = stopFight(story, island, stop);
  if (!monster) return { ok: false, reason: 'no-fight' };
  return { ok: true, monster, sea: seaNumber(story, island) };
}

export interface MapWin {
  readonly progress: MapProgress;
  readonly firstClear: boolean;
  readonly bonusShards: number;
}

/** A won stop battle: clear the stop; the first clear pays bonus shards. Losses change nothing. */
export function settleMapWin(story: StoryPack, progress: MapProgress, island: string, stop: string): MapWin {
  if (isStopCleared(progress, island, stop)) return { progress, firstClear: false, bonusShards: 0 };
  return { progress: clearStop(progress, island, stop), firstClear: true, bonusShards: firstClearShards(story, island) };
}
