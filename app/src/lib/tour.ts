// First-run tours (Brad, Dec 20, 2026: "it was really confusing on where to go and what to do").
// Which tours this phone has seen. Per device, so a new phone shows them again; Settings can replay.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface TourState {
  readonly seen: Readonly<Record<string, boolean>>;
  /** False until the saved state has loaded, so a returning family never sees a tour flash. */
  readonly hydrated: boolean;
  markSeen(key: string): void;
  resetAll(): void;
}

export const useTours = create<TourState>()(
  persist(
    (set) => ({
      seen: {},
      hydrated: false,
      markSeen: (key) => set((s) => ({ seen: { ...s.seen, [key]: true } })),
      resetAll: () => set({ seen: {} }),
    }),
    {
      name: 'chore-legends-tours',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ seen: s.seen }),
      onRehydrateStorage: () => () => useTours.setState({ hydrated: true }),
    },
  ),
);

export const PARENT_TOUR = 'parent';
export const kidTourKey = (memberId: string) => `kid:${memberId}`;
