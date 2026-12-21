// Zustand session store: who is signed in, their family claims, mode, selected kid and the
// parent unlock window. Only `mode`, `selectedKidId` and `lastSupportAdDay` are persisted;
// the PIN and unlock window live in memory only.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { Role } from './models';
import { PARENT_UNLOCK_MS, isParentModeActive, type AppMode } from './policy';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

export interface Claims {
  readonly fid: string | null;
  readonly role: Role | null;
  readonly mid: string | null;
}

export interface SessionState {
  readonly status: AuthStatus;
  readonly uid: string | null;
  readonly isAnonymous: boolean;
  readonly emailVerified: boolean;
  readonly fid: string | null;
  readonly role: Role | null;
  /** The parent's own member id (parents only). */
  readonly mid: string | null;
  readonly mode: AppMode;
  /** The kid currently playing in kid mode. */
  readonly selectedKidId: string | null;
  /**
   * The grown-up PIN was typed when a grown-up's hero was picked (Brad, Dec 21). Not persisted: after a
   * restart a grown-up hero goes back to the picker, so a kid can't open the app as a parent.
   */
  readonly grownUpPicked: boolean;
  /** Epoch ms until which a shared device is unlocked for parent actions. */
  readonly parentUnlockedUntil: number | null;
  /** PIN typed on a shared device, held in memory for parent callables until the unlock ends. */
  readonly devicePin: string | null;
  readonly lastSupportAdDay: string | null;

  setSignedOut(): void;
  setUser(user: { uid: string; isAnonymous: boolean; emailVerified: boolean }, claims: Claims): void;
  /** grownUp: the PIN was checked for a grown-up's hero. */
  selectKid(mid: string | null, grownUp?: boolean): void;
  enterKidMode(): void;
  /** After verifyPin succeeds. */
  unlockParent(pin: string, now: number): void;
  lockParent(): void;
  setLastSupportAdDay(day: string): void;
}

const signedOutState = {
  status: 'signedOut' as const,
  uid: null,
  isAnonymous: false,
  emailVerified: false,
  fid: null,
  role: null,
  mid: null,
  mode: 'parent' as const,
  parentUnlockedUntil: null,
  devicePin: null,
};

export const useSession = create<SessionState>()(
  persist(
    (set, get) => ({
      status: 'loading',
      uid: null,
      isAnonymous: false,
      emailVerified: false,
      fid: null,
      role: null,
      mid: null,
      mode: 'parent',
      selectedKidId: null,
      grownUpPicked: false,
      parentUnlockedUntil: null,
      devicePin: null,
      lastSupportAdDay: null,

      setSignedOut: () => set({ ...signedOutState, selectedKidId: null, grownUpPicked: false }),

      setUser: (user, claims) => {
        const prev = get();
        const sameUser = prev.uid === user.uid;
        // Devices start in kid mode (a PIN unlock never survives a restart). A parent's phone keeps
        // its persisted mode, so a kid who restarts the app stays in kid mode.
        const mode: AppMode =
          claims.role === 'device' ? (sameUser ? prev.mode : 'kid') : claims.role === 'parent' ? prev.mode : 'parent';
        set({
          status: 'signedIn',
          uid: user.uid,
          isAnonymous: user.isAnonymous,
          emailVerified: user.emailVerified,
          fid: claims.fid,
          role: claims.role,
          mid: claims.mid,
          mode,
          selectedKidId: claims.fid && claims.fid === prev.fid ? prev.selectedKidId : null,
        });
      },

      selectKid: (mid, grownUp = false) => set({ selectedKidId: mid, grownUpPicked: grownUp }),

      enterKidMode: () => set({ mode: 'kid', parentUnlockedUntil: null, devicePin: null }),

      unlockParent: (pin, now) =>
        set((s) => ({
          mode: 'parent',
          parentUnlockedUntil: s.role === 'device' ? now + PARENT_UNLOCK_MS : null,
          devicePin: s.role === 'device' ? pin : null,
        })),

      lockParent: () => set({ mode: 'kid', parentUnlockedUntil: null, devicePin: null }),

      setLastSupportAdDay: (day) => set({ lastSupportAdDay: day }),
    }),
    {
      name: 'chore-legends-session',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ selectedKidId: s.selectedKidId, lastSupportAdDay: s.lastSupportAdDay, mode: s.mode }),
    },
  ),
);

/** Snapshot helper for non-React code. */
export function parentModeActiveNow(): boolean {
  const s = useSession.getState();
  return isParentModeActive({ mode: s.mode, role: s.role, parentUnlockedUntil: s.parentUnlockedUntil }, Date.now());
}

export function parseClaims(raw: Readonly<Record<string, unknown>>): Claims {
  const fid = typeof raw.fid === 'string' && raw.fid.length > 0 ? raw.fid : null;
  const role = raw.role === 'parent' || raw.role === 'device' ? raw.role : null;
  const mid = typeof raw.mid === 'string' && raw.mid.length > 0 ? raw.mid : null;
  return { fid, role, mid };
}
