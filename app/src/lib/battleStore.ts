// The battle the kid is about to play (from startBattle). Memory only.

import type { HeroSnapshot, MonsterDef } from '@chore-legends/engine';
import { create } from 'zustand';

export interface ActiveBattle {
  readonly battleId: string;
  readonly memberId: string;
  readonly seed: number;
  readonly monster: MonsterDef;
  readonly hero: HeroSnapshot;
  /** Island the fight is on (map battles): its painting is the battle backdrop. */
  readonly islandId?: string;
}

interface BattleStore {
  readonly active: ActiveBattle | null;
  setActive(b: ActiveBattle | null): void;
}

export const useBattleStore = create<BattleStore>()((set) => ({
  active: null,
  setActive: (active) => set({ active }),
}));
