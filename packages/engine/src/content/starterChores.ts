import type { AgeBand, ChoreSchedule, Difficulty } from '../types';

export interface StarterChore {
  readonly ageBand: AgeBand;
  readonly title: string;
  /** Emoji placeholder icon. */
  readonly icon: string;
  readonly difficulty: Difficulty;
  readonly schedule: ChoreSchedule;
}

// Weekdays: 0 = Sunday ... 6 = Saturday.
const DAILY: ChoreSchedule = { type: 'daily' };
const SCHOOL_DAYS: ChoreSchedule = { type: 'daily', days: [1, 2, 3, 4, 5] };
const weekly = (day: 0 | 1 | 2 | 3 | 4 | 5 | 6): ChoreSchedule => ({ type: 'weekly', days: [day] });

/** Starter chore packs, 8-10 per age band, offered during onboarding and in "add from starter pack". */
export const STARTER_CHORES: readonly StarterChore[] = [
  // 5-6: tiny, concrete, mostly daily.
  { ageBand: '5-6', title: 'Make my bed', icon: '🛏️', difficulty: 1, schedule: DAILY },
  { ageBand: '5-6', title: 'Put toys away', icon: '🧸', difficulty: 1, schedule: DAILY },
  { ageBand: '5-6', title: 'Feed the pet', icon: '🐶', difficulty: 1, schedule: DAILY },
  { ageBand: '5-6', title: 'Brush my teeth', icon: '🪥', difficulty: 1, schedule: DAILY },
  { ageBand: '5-6', title: 'Dirty clothes in the hamper', icon: '🧺', difficulty: 1, schedule: DAILY },
  { ageBand: '5-6', title: 'Help set the table', icon: '🍽️', difficulty: 2, schedule: DAILY },
  { ageBand: '5-6', title: 'Water the plants', icon: '🪴', difficulty: 1, schedule: weekly(3) },
  { ageBand: '5-6', title: 'Match the socks', icon: '🧦', difficulty: 2, schedule: weekly(6) },
  { ageBand: '5-6', title: 'Tidy my room', icon: '🧹', difficulty: 2, schedule: weekly(0) },

  // 7-9: more responsibility, a few weekly jobs.
  { ageBand: '7-9', title: 'Make my bed', icon: '🛏️', difficulty: 1, schedule: DAILY },
  { ageBand: '7-9', title: 'Feed the pet', icon: '🐶', difficulty: 1, schedule: DAILY },
  { ageBand: '7-9', title: 'Tidy my room', icon: '🧹', difficulty: 2, schedule: DAILY },
  { ageBand: '7-9', title: 'Set and clear the table', icon: '🍽️', difficulty: 2, schedule: DAILY },
  { ageBand: '7-9', title: 'Homework and reading', icon: '📚', difficulty: 2, schedule: SCHOOL_DAYS },
  { ageBand: '7-9', title: 'Unload the dishwasher', icon: '🍴', difficulty: 2, schedule: DAILY },
  { ageBand: '7-9', title: 'Take out the trash', icon: '🗑️', difficulty: 2, schedule: weekly(2) },
  { ageBand: '7-9', title: 'Fold my laundry', icon: '👕', difficulty: 3, schedule: weekly(6) },
  { ageBand: '7-9', title: 'Water the plants', icon: '🪴', difficulty: 1, schedule: weekly(3) },
  { ageBand: '7-9', title: 'Vacuum my room', icon: '🧽', difficulty: 3, schedule: weekly(0) },

  // 10-12: bigger jobs, full laundry, bathroom.
  { ageBand: '10-12', title: 'Make my bed', icon: '🛏️', difficulty: 1, schedule: DAILY },
  { ageBand: '10-12', title: 'Clean my room', icon: '🧹', difficulty: 2, schedule: DAILY },
  { ageBand: '10-12', title: 'Homework', icon: '📚', difficulty: 3, schedule: SCHOOL_DAYS },
  { ageBand: '10-12', title: 'Do the dishes', icon: '🍽️', difficulty: 3, schedule: DAILY },
  { ageBand: '10-12', title: 'Walk and feed the pet', icon: '🐕', difficulty: 2, schedule: DAILY },
  { ageBand: '10-12', title: 'Trash and recycling', icon: '🗑️', difficulty: 2, schedule: weekly(2) },
  { ageBand: '10-12', title: 'Do my laundry', icon: '👕', difficulty: 4, schedule: weekly(6) },
  { ageBand: '10-12', title: 'Vacuum the living room', icon: '🧽', difficulty: 3, schedule: weekly(0) },
  { ageBand: '10-12', title: 'Clean the bathroom sink', icon: '🚿', difficulty: 4, schedule: weekly(4) },
  { ageBand: '10-12', title: 'Help cook dinner', icon: '🍳', difficulty: 3, schedule: weekly(5) },
];

/** Starter chores for one age band. */
export function starterChoresFor(ageBand: AgeBand): StarterChore[] {
  return STARTER_CHORES.filter((c) => c.ageBand === ageBand);
}
