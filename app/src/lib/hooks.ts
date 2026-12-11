// React hooks over Firestore snapshot listeners, scoped to the signed-in family.

import { isEventActive, isoWeekId, localDayId, startingMap, type LiveEvent, type MapProgress } from '@chore-legends/engine';
import {
  onSnapshot,
  query,
  where,
  type DocumentReference,
  type DocumentData,
  type Query,
} from '@react-native-firebase/firestore';
import { useEffect, useMemo, useState } from 'react';

import { recordError } from './crash';
import {
  appConfigRef,
  choresCol,
  completionsCol,
  familyRef,
  heroesCol,
  mapRef,
  membersCol,
  raidRef,
  redemptionsCol,
  rewardsCol,
} from './firebase';
import { isPremiumActive } from './freeTier';
import {
  DEFAULT_APP_CONFIG,
  type AppConfig,
  type Chore,
  type Completion,
  type Family,
  type Hero,
  type Member,
  type Raid,
  type Redemption,
  type Reward,
} from './models';
import { isParentModeActive } from './policy';
import { useSession } from './session';

export interface Live<T> {
  readonly data: T;
  readonly loading: boolean;
  readonly error: Error | null;
}

function useDocSnapshot<T>(makeRef: (() => DocumentReference<T, DocumentData>) | null, key: string, fallback: T | null): Live<T | null> {
  const [state, setState] = useState<Live<T | null>>({ data: fallback, loading: makeRef !== null, error: null });
  useEffect(() => {
    if (!makeRef) {
      setState({ data: fallback, loading: false, error: null });
      return undefined;
    }
    setState((s) => ({ ...s, loading: true }));
    return onSnapshot(
      makeRef(),
      (snap) => setState({ data: snap.exists() ? (snap.data() ?? fallback) : fallback, loading: false, error: null }),
      (error) => {
        recordError(error, `snapshot.doc.${key.split(':')[0] ?? 'doc'}`);
        setState({ data: fallback, loading: false, error });
      },
    );
    // makeRef is recreated every render; `key` captures its identity.
  }, [key]);
  return state;
}

function useQuerySnapshot<T>(makeQuery: (() => Query<T, DocumentData>) | null, key: string): Live<T[]> {
  const [state, setState] = useState<Live<T[]>>({ data: [], loading: makeQuery !== null, error: null });
  useEffect(() => {
    if (!makeQuery) {
      setState({ data: [], loading: false, error: null });
      return undefined;
    }
    setState((s) => ({ ...s, loading: true }));
    return onSnapshot(
      makeQuery(),
      (snap) => setState({ data: snap.docs.map((d) => d.data()), loading: false, error: null }),
      (error) => {
        recordError(error, `snapshot.query.${key.split(':')[0] ?? 'query'}`);
        setState({ data: [], loading: false, error });
      },
    );
  }, [key]);
  return state;
}

export function useFid(): string | null {
  return useSession((s) => s.fid);
}

export function useFamily(): Live<Family | null> {
  const fid = useFid();
  return useDocSnapshot(fid ? () => familyRef(fid) : null, `family:${fid ?? ''}`, null);
}

export function usePremium(): boolean {
  const { data } = useFamily();
  return isPremiumActive(data?.premium, Date.now());
}

export function useTimeZone(): string {
  const { data } = useFamily();
  return data?.settings.timeZone ?? 'UTC';
}

export function useMembers(): Live<Member[]> {
  const fid = useFid();
  return useQuerySnapshot(fid ? () => membersCol(fid) : null, `members:${fid ?? ''}`);
}

/** Kids in a stable order (by when they were added, then nickname). Never ranked by score. */
export function useKids(): Live<Member[]> {
  const members = useMembers();
  const kids = useMemo(
    () =>
      members.data
        .filter((m) => m.role === 'kid')
        .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.nickname.localeCompare(b.nickname)),
    [members.data],
  );
  return { ...members, data: kids };
}

export function useHeroes(): Live<Hero[]> {
  const fid = useFid();
  return useQuerySnapshot(fid ? () => heroesCol(fid) : null, `heroes:${fid ?? ''}`);
}

export function useHero(mid: string | null): Hero | null {
  const heroes = useHeroes();
  return useMemo(() => heroes.data.find((h) => h.id === mid) ?? null, [heroes.data, mid]);
}

/** A kid's island map progress; a kid with no map doc yet starts on the first island. */
export function useMap(mid: string | null): MapProgress {
  const fid = useFid();
  const live = useDocSnapshot<MapProgress>(fid && mid ? () => mapRef(fid, mid) : null, `map:${fid ?? ''}:${mid ?? ''}`, null);
  return useMemo(() => live.data ?? startingMap(), [live.data]);
}

export function useChores(): Live<Chore[]> {
  const fid = useFid();
  return useQuerySnapshot(fid ? () => choresCol(fid) : null, `chores:${fid ?? ''}`);
}

export function usePendingCompletions(): Live<Completion[]> {
  const fid = useFid();
  return useQuerySnapshot(
    fid ? () => query(completionsCol(fid), where('status', '==', 'pending')) : null,
    `pending:${fid ?? ''}`,
  );
}

/** Completions whose period is one of `periods` (max 30, Firestore 'in' limit). */
export function useCompletionsForPeriods(periods: readonly string[]): Live<Completion[]> {
  const fid = useFid();
  const list = useMemo(() => [...new Set(periods)].slice(0, 30), [periods]);
  const key = `periods:${fid ?? ''}:${list.join(',')}`;
  return useQuerySnapshot(
    fid && list.length > 0 ? () => query(completionsCol(fid), where('period', 'in', list)) : null,
    key,
  );
}

export function useRewards(): Live<Reward[]> {
  const fid = useFid();
  return useQuerySnapshot(fid ? () => rewardsCol(fid) : null, `rewards:${fid ?? ''}`);
}

/** Open reward requests only. History is never loaded, so reads don't grow with the family's age. */
export function useRedemptions(): Live<Redemption[]> {
  const fid = useFid();
  return useQuerySnapshot(
    fid ? () => query(redemptionsCol(fid), where('status', '==', 'requested')) : null,
    `redemptions:${fid ?? ''}`,
  );
}

/** The live event from config/app while it is running, else null. Re-checked every minute. */
export function useActiveEvent(): LiveEvent | null {
  const config = useAppConfig();
  const { now } = useToday();
  return isEventActive(config.event, now) ? config.event : null;
}

export function useCurrentRaid(): Live<Raid | null> {
  const fid = useFid();
  const tz = useTimeZone();
  const weekId = isoWeekId(Date.now(), tz);
  return useDocSnapshot(fid ? () => raidRef(fid, weekId) : null, `raid:${fid ?? ''}:${weekId}`, null);
}

export function useAppConfig(): AppConfig {
  const uid = useSession((s) => s.uid);
  const live = useDocSnapshot<AppConfig>(uid ? appConfigRef : null, `config:${uid ?? ''}`, DEFAULT_APP_CONFIG);
  return live.data ?? DEFAULT_APP_CONFIG;
}

/** Today's local day id in the family time zone, refreshed every minute. */
export function useToday(): { dayId: string; weekId: string; now: number } {
  const tz = useTimeZone();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return { dayId: localDayId(now, tz), weekId: isoWeekId(now, tz), now };
}

/** Re-evaluates parent mode every few seconds so device unlocks expire on time. */
export function useParentModeActive(): boolean {
  const mode = useSession((s) => s.mode);
  const role = useSession((s) => s.role);
  const until = useSession((s) => s.parentUnlockedUntil);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (role !== 'device' || until === null) return undefined;
    const t = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(t);
  }, [role, until]);
  return isParentModeActive({ mode, role, parentUnlockedUntil: until }, now);
}
