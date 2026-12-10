import type { AgeBand } from '../types';
import type { PackStarterChore } from './pack';
import { CORE_PACK } from './pack.generated';

/** A starter chore offered during onboarding and in "add from starter pack". */
export type StarterChore = PackStarterChore;

/** Starter chore packs, 8-10 per age band, from the content pack (content/packs/core/starter-chores.json). */
export const STARTER_CHORES: readonly StarterChore[] = CORE_PACK.starterChores;

/** Starter chores for one age band. */
export function starterChoresFor(ageBand: AgeBand): StarterChore[] {
  return STARTER_CHORES.filter((c) => c.ageBand === ageBand);
}
