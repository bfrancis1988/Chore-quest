import { router } from 'expo-router';
import { choreReward, countMetDays, WEEKLY_GOAL_DAYS, weeklyGoalMet } from '@chore-legends/engine';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { HeroAvatar } from '@/components/HeroAvatar';
import { GoalReachedCards } from '@/components/GoalReachedCards';
import { ParentHeader } from '@/components/ParentHeader';
import { ProgressBar } from '@/components/ProgressBar';
import { Scene } from '@/components/Scene';
import { Card, Notice, SectionTitle } from '@/components/ui';
import { api, type CompletionDecision } from '@/lib/api';
import { daysThisWeekSoFar } from '@/lib/completion';
import { recordError } from '@/lib/crash';
import { friendlyError } from '@/lib/errors';
import { useChores, useCompletionsForPeriods, useKids, usePendingCompletions, useTimeZone, useToday } from '@/lib/hooks';
import { pinForCallable } from '@/lib/policy';
import { useSession } from '@/lib/session';
import { colors, font, fonts, radius, space, touch } from '@/theme/theme';
import { EmptyState } from '@/components/EmptyState';

/** Today: pending approvals (Approve all in one tap) and a short daily summary. */
export default function Today() {
  const pending = usePendingCompletions();
  const chores = useChores();
  const kids = useKids();
  const tz = useTimeZone();
  const { dayId, weekId, now } = useToday();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const week = useMemo(() => daysThisWeekSoFar(now, tz), [now, tz]);
  const periods = useMemo(() => [...week.map((d) => d.dayId), weekId], [week, weekId]);
  const recent = useCompletionsForPeriods(periods);

  const choreById = useMemo(() => new Map(chores.data.map((c) => [c.id, c])), [chores.data]);
  const kidById = useMemo(() => new Map(kids.data.map((k) => [k.id, k])), [kids.data]);
  const rows = useMemo(
    () => [...pending.data].sort((a, b) => (a.submittedAt ?? 0) - (b.submittedAt ?? 0)),
    [pending.data],
  );

  const decide = async (ids: string[], decision: CompletionDecision, key: string) => {
    if (ids.length === 0) return;
    setBusy(key);
    setError(null);
    try {
      const s = useSession.getState();
      await api.decideCompletions({ ids, decision, pin: pinForCallable(s.role, s.devicePin) });
    } catch (e: unknown) {
      recordError(e, 'today.decide');
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Scene>
      <ParentHeader title="Today" />
      {error ? <Notice tone="warn">{error}</Notice> : null}
      <GoalReachedCards />

      <SectionTitle>Waiting for you ({rows.length})</SectionTitle>
      {rows.length === 0 ? (
        <Notice tone="ok">All caught up. Nice work!</Notice>
      ) : (
        <>
          <BigButton
            label={`Approve all (${rows.length})`}
            icon="✅"
            tone="leaf"
            busy={busy === 'all'}
            disabled={busy !== null}
            onPress={() => decide(rows.map((r) => r.id), 'approve', 'all')}
          />
          {rows.map((c) => {
            const chore = choreById.get(c.choreId);
            const kid = kidById.get(c.memberId);
            const reward = chore ? choreReward(chore.difficulty) : null;
            return (
              <Card key={c.id} style={styles.row}>
                <Text style={styles.icon}>{chore?.icon ?? '⭐'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{chore?.title ?? 'Chore'}</Text>
                  <Text style={styles.meta}>
                    {kid?.nickname ?? 'Kid'} · {c.period}
                    {reward ? ` · +${reward.stars}⭐ +${reward.gold} gold` : ''}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Not yet: ${chore?.title ?? 'chore'} for ${kid?.nickname ?? 'kid'}`}
                  disabled={busy !== null}
                  onPress={() => decide([c.id], 'reject', c.id)}
                  style={[styles.small, styles.no]}
                >
                  <Text style={styles.smallText}>Not yet</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Approve: ${chore?.title ?? 'chore'} for ${kid?.nickname ?? 'kid'}`}
                  disabled={busy !== null}
                  onPress={() => decide([c.id], 'approve', c.id)}
                  style={[styles.small, styles.yes]}
                >
                  <Text style={[styles.smallText, { color: colors.white }]}>Approve</Text>
                </Pressable>
              </Card>
            );
          })}
        </>
      )}

      <SectionTitle>Daily summary</SectionTitle>
      {kids.data.length === 0 ? (
        <EmptyState
          art="🏰"
          title="Let's add your heroes"
          body="Add your kids and their quests show up here each day."
          action={{ label: 'Add your kids', icon: '🛡️', onPress: () => router.push('/family') }}
        />
      ) : null}
      {kids.data.map((k) => {
        const approved = recent.data.filter((c) => c.memberId === k.id && c.status === 'approved');
        const today = approved.filter((c) => c.period === dayId).length;
        const approvedDays = new Set(approved.map((c) => c.period).filter((p) => p !== weekId));
        const restDayIds = week.filter((d) => k.restDays.includes(d.weekday)).map((d) => d.dayId);
        const met = countMetDays(approvedDays, restDayIds);
        return (
          <Card key={k.id}>
            <View style={styles.row}>
              <HeroAvatar heroClass={k.heroClass} gender={k.gender} size={48} accessibilityLabel={`${k.nickname}'s hero`} />
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{k.nickname}</Text>
                <Text style={styles.meta}>
                  {today} approved today{weeklyGoalMet(met) ? ' · weekly goal met 🎉' : ''}
                </Text>
              </View>
            </View>
            <ProgressBar
              value={met}
              max={WEEKLY_GOAL_DAYS}
              caption={`${met} of ${WEEKLY_GOAL_DAYS} days this week (rest days count)`}
              color={colors.gold}
              accessibilityLabel={`${k.nickname}'s weekly goal`}
            />
          </Card>
        );
      })}
    </Scene>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  icon: { fontFamily: fonts.body, fontSize: 32 },
  title: { fontSize: font.large, fontFamily: fonts.heavy, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: font.small, color: colors.inkSoft },
  small: {
    minHeight: touch.parent,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    justifyContent: 'center',
    borderWidth: 2,
  },
  no: { backgroundColor: colors.white, borderColor: colors.parchmentEdge },
  yes: { backgroundColor: colors.leaf, borderColor: colors.leafDark },
  smallText: { fontSize: font.body, fontFamily: fonts.heavy, color: colors.ink },
});
