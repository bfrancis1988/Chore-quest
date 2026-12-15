// Family goals for parent screens. They are read through a PIN-checked call (never a direct read),
// so parents on a shared kid device see them too; kids never get the parent's text.

import { parseFamilyGoal, parseGoalBar, type FamilyGoal, type GoalBar } from '@chore-legends/engine';
import { onSnapshot, query, where } from '@react-native-firebase/firestore';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { api } from './api';
import { recordError } from './crash';
import { friendlyError } from './errors';
import { goalBarsCol } from './firebase';
import { useFid } from './hooks';
import { pinForCallable } from './policy';
import { useSession } from './session';

export type FamilyGoalRow = FamilyGoal & { readonly id: string };

/** Pin to send with goal calls (only shared kid devices need it). */
export function goalPin(): string | undefined {
  const s = useSession.getState();
  return pinForCallable(s.role, s.devicePin);
}

export function useFamilyGoals(): { goals: FamilyGoalRow[]; loading: boolean; error: string | null; refresh: () => Promise<void> } {
  const fid = useFid();
  const [goals, setGoals] = useState<FamilyGoalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!fid) return;
    try {
      const pin = goalPin();
      const out = await api.listFamilyGoals(pin ? { pin } : {});
      const rows = (Array.isArray(out.goals) ? out.goals : []).map((g) => {
        const id = typeof (g as { id?: unknown }).id === 'string' ? (g as { id: string }).id : '';
        return { ...parseFamilyGoal(g), id };
      });
      setGoals(rows.filter((g) => g.id !== ''));
      setError(null);
    } catch (e: unknown) {
      recordError(e, 'goals.list');
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }, [fid]);

  useFocusEffect(
    useCallback(() => {
      refresh().catch(() => undefined);
    }, [refresh]),
  );

  return { goals, loading, error, refresh };
}

/** "Mystery goal" bars a kid can see (numbers only). */
export function useGoalBars(mid: string | null): (GoalBar & { readonly id: string })[] {
  const fid = useFid();
  const [bars, setBars] = useState<(GoalBar & { readonly id: string })[]>([]);
  useEffect(() => {
    if (!fid || !mid) {
      setBars([]);
      return;
    }
    return onSnapshot(
      query(goalBarsCol(fid), where('memberIds', 'array-contains', mid)),
      (snap) => setBars(snap.docs.map((d) => ({ ...parseGoalBar(d.data()), id: d.id })).filter((b) => b.status !== 'given')),
      (e: unknown) => recordError(e, 'goals.bars'),
    );
  }, [fid, mid]);
  return bars;
}
