import {
  DIFFICULTIES,
  GOAL_LIMITS,
  goalCountsText,
  goalProgressNow,
  type Difficulty,
  type GoalCounts,
  type GoalDaysMode,
  type GoalMissRule,
  type Weekday,
} from '@chore-legends/engine';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { ProgressBar } from '@/components/ProgressBar';
import { Scene } from '@/components/Scene';
import { Body, Card, Chip, ChipRow, Field, Notice, SectionTitle, TextLink, Title, Toggle } from '@/components/ui';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { friendlyError } from '@/lib/errors';
import { goalPin, useFamilyGoals, type FamilyGoalRow } from '@/lib/familyGoals';
import { useChores, usePlayers, useToday } from '@/lib/hooks';
import type { Chore, Member } from '@/lib/models';
import { colors, font, fonts, space } from '@/theme/theme';
import { EmptyState } from '@/components/EmptyState';

const COUNTS: readonly { readonly id: GoalCounts; readonly label: string }[] = [
  { id: 'chores', label: 'Chores done' },
  { id: 'stars', label: 'Stars earned' },
  { id: 'choreDays', label: 'Days of one chore' },
  { id: 'choreTimes', label: 'Times of one chore' },
];

interface Draft {
  readonly title: string;
  readonly note: string;
  readonly memberIds: string[];
  readonly counts: GoalCounts;
  readonly minDifficulty: Difficulty;
  readonly choreId: string | null;
  readonly daysMode: GoalDaysMode;
  readonly missRule: GoalMissRule;
  readonly target: string;
  readonly endsOn: string;
  readonly showKid: boolean;
}

const EMPTY: Draft = {
  title: '',
  note: '',
  memberIds: [],
  counts: 'chores',
  minDifficulty: 1,
  choreId: null,
  daysMode: 'total',
  missRule: 'reset',
  target: '',
  endsOn: '',
  showKid: false,
};

function draftOf(g: FamilyGoalRow): Draft {
  return {
    title: g.title,
    note: g.note,
    memberIds: [...g.memberIds],
    counts: g.counts,
    minDifficulty: g.minDifficulty,
    choreId: g.choreId,
    daysMode: g.daysMode,
    missRule: g.missRule,
    target: String(g.target),
    endsOn: g.endsOn ?? '',
    showKid: g.showKid,
  };
}

const toggleIn = <T,>(list: readonly T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function Editor({
  initial,
  goalId,
  kids,
  chores,
  onDone,
}: {
  initial: Draft;
  goalId: string | null;
  kids: readonly Member[];
  chores: readonly Chore[];
  onDone: () => void;
}) {
  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (patch: Partial<Draft>) => setD((prev) => ({ ...prev, ...patch }));
  const needsChore = d.counts === 'choreDays' || d.counts === 'choreTimes';
  const kidChores = chores.filter((c) => c.active && (d.memberIds.length === 0 || c.assignees.some((a) => d.memberIds.includes(a))));
  const target = Number.parseInt(d.target, 10);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const pin = goalPin();
      await api.saveFamilyGoal({
        ...(goalId ? { goalId } : {}),
        // Notes are one paragraph: line breaks become spaces.
        title: d.title.replace(/\s+/g, ' ').trim(),
        note: d.note.replace(/\s+/g, ' ').trim(),
        memberIds: d.memberIds,
        counts: d.counts,
        minDifficulty: d.minDifficulty,
        choreId: needsChore ? d.choreId : null,
        daysMode: d.daysMode,
        missRule: d.missRule,
        target,
        endsOn: d.endsOn.trim() === '' ? null : d.endsOn.trim(),
        showKid: d.showKid,
        ...(pin ? { pin } : {}),
      });
      onDone();
    } catch (e: unknown) {
      recordError(e, 'goals.save');
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!goalId) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    try {
      const pin = goalPin();
      await api.deleteFamilyGoal({ goalId, ...(pin ? { pin } : {}) });
      onDone();
    } catch (e: unknown) {
      recordError(e, 'goals.delete');
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const valid =
    d.title.trim().length > 0 &&
    d.memberIds.length > 0 &&
    Number.isInteger(target) &&
    target >= 1 &&
    target <= GOAL_LIMITS.target &&
    (!needsChore || d.choreId !== null) &&
    (d.endsOn.trim() === '' || /^\d{4}-\d{2}-\d{2}$/.test(d.endsOn.trim()));

  return (
    <>
      <Title>{goalId ? 'Edit goal' : 'New family goal'}</Title>
      <TextLink label="Back to goals" onPress={onDone} />
      {error ? <Notice tone="warn">{error}</Notice> : null}
      <Card>
        <Field label="Goal (only grown-ups see this)" value={d.title} onChangeText={(t) => set({ title: t })} maxLength={GOAL_LIMITS.title} placeholder="New game console" />
        <Field label="Note (optional)" value={d.note} onChangeText={(t) => set({ note: t })} maxLength={GOAL_LIMITS.note} placeholder="For the summer, if the room stays tidy" />
        <SectionTitle>For</SectionTitle>
        <ChipRow>
          {kids.map((k) => (
            <Chip key={k.id} label={k.nickname} selected={d.memberIds.includes(k.id)} onPress={() => set({ memberIds: toggleIn(d.memberIds, k.id) })} />
          ))}
        </ChipRow>
        {d.memberIds.length > 1 ? <Body>With more than one kid, everyone's chores add up together.</Body> : null}
      </Card>
      <Card>
        <SectionTitle>What counts</SectionTitle>
        <ChipRow>
          {COUNTS.map((c) => (
            <Chip key={c.id} label={c.label} selected={d.counts === c.id} onPress={() => set({ counts: c.id })} />
          ))}
        </ChipRow>
        {d.counts === 'chores' ? (
          <>
            <Body>Only chores at this level or higher count.</Body>
            <ChipRow>
              {DIFFICULTIES.map((n) => (
                <Chip key={n} label={'⭐'.repeat(n)} accessibilityLabel={`Level ${n} or higher`} selected={d.minDifficulty === n} onPress={() => set({ minDifficulty: n })} />
              ))}
            </ChipRow>
          </>
        ) : null}
        {needsChore ? (
          <>
            <Body>Which chore? Make one like "15-minute run" for a fitness goal.</Body>
            <ChipRow>
              {kidChores.map((c) => (
                <Chip key={c.id} label={c.title} icon={c.icon} selected={d.choreId === c.id} onPress={() => set({ choreId: c.id })} />
              ))}
            </ChipRow>
            {kidChores.length === 0 ? <Body>No chores for these kids yet.</Body> : null}
          </>
        ) : null}
        {d.counts === 'choreDays' ? (
          <>
            <ChipRow>
              <Chip label="Days in total" selected={d.daysMode === 'total'} onPress={() => set({ daysMode: 'total' })} />
              <Chip label="Days in a row" selected={d.daysMode === 'streak'} onPress={() => set({ daysMode: 'streak' })} />
            </ChipRow>
            {d.daysMode === 'streak' ? (
              <>
                <Body>Days the chore isn't due and rest days never break it. After a missed day:</Body>
                <ChipRow>
                  <Chip label="Start over" selected={d.missRule === 'reset'} onPress={() => set({ missRule: 'reset' })} />
                  <Chip label="Forgive 1 a week" selected={d.missRule === 'forgiveOne'} onPress={() => set({ missRule: 'forgiveOne' })} />
                </ChipRow>
              </>
            ) : null}
          </>
        ) : null}
        <Field label="Target" value={d.target} onChangeText={(t) => set({ target: t.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={6} placeholder="100" />
        <Field label="Last day that counts (optional, YYYY-MM-DD)" value={d.endsOn} onChangeText={(t) => set({ endsOn: t })} maxLength={10} placeholder="2027-06-01" autoCapitalize="none" />
      </Card>
      <Card>
        <Toggle label="Show a Mystery goal bar to the kids (no words, just progress)" value={d.showKid} onValueChange={(v) => set({ showKid: v })} />
      </Card>
      <BigButton label={busy ? 'Saving...' : 'Save goal'} icon="🎯" disabled={busy || !valid} onPress={() => save().catch(() => undefined)} />
      {goalId ? (
        <BigButton
          label={confirmDelete ? 'Tap again to delete for good' : 'Delete goal'}
          icon="🗑️"
          tone="berry"
          disabled={busy}
          onPress={() => remove().catch(() => undefined)}
        />
      ) : null}
    </>
  );
}

function GoalCard({
  goal,
  kids,
  chores,
  today,
  onEdit,
  onChanged,
}: {
  goal: FamilyGoalRow;
  kids: readonly Member[];
  chores: readonly Chore[];
  today: string;
  onEdit: () => void;
  onChanged: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chore = chores.find((c) => c.id === goal.choreId) ?? null;
  const restDays = [...new Set(kids.filter((k) => goal.memberIds.includes(k.id)).flatMap((k) => k.restDays))] as Weekday[];
  const progress = goalProgressNow(goal, { schedule: chore?.schedule ?? null, restDays, today });
  const names = kids.filter((k) => goal.memberIds.includes(k.id)).map((k) => k.nickname).join(', ');

  const run = async (label: string, fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await onChanged();
    } catch (e: unknown) {
      recordError(e, `goals.${label}`);
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };
  const pin = () => {
    const p = goalPin();
    return p ? { pin: p } : {};
  };
  const adjust = (delta: number) => run('adjust', () => api.adjustFamilyGoal({ goalId: goal.id, delta, ...pin() }));
  const given = (v: boolean) => run('given', () => api.setFamilyGoalGiven({ goalId: goal.id, given: v, ...pin() }));

  return (
    <Card>
      <Text style={styles.goalTitle}>{goal.status === 'reached' ? `🎉 ${goal.title}` : goal.status === 'given' ? `✅ ${goal.title}` : `🎯 ${goal.title}`}</Text>
      {goal.note ? <Body>{goal.note}</Body> : null}
      <Text style={styles.meta}>{`${goalCountsText(goal, chore?.title ?? null)} · ${names || 'no kids'}${goal.endsOn ? ` · until ${goal.endsOn}` : ''}${goal.showKid ? ' · kids see a Mystery bar' : ''}`}</Text>
      <ProgressBar
        value={progress}
        max={goal.target}
        color={goal.status === 'active' ? colors.royal : colors.leaf}
        caption={`${progress} of ${goal.target}`}
        accessibilityLabel={`${goal.title}: ${progress} of ${goal.target}`}
      />
      {goal.status === 'reached' ? <Notice tone="ok">Goal reached! Mark it given once the reward is handed over.</Notice> : null}
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {goal.status !== 'given' ? (
        <ChipRow>
          {[-10, -1, 1, 10].map((n) => (
            <Chip key={n} label={n > 0 ? `+${n}` : String(n)} accessibilityLabel={`${n > 0 ? 'Add' : 'Take away'} ${Math.abs(n)}`} selected={false} disabled={busy} onPress={() => adjust(n).catch(() => undefined)} />
          ))}
        </ChipRow>
      ) : null}
      <View style={styles.actions}>
        <TextLink label="Edit" onPress={onEdit} />
        {goal.status === 'reached' ? <TextLink label="Mark given" onPress={() => given(true).catch(() => undefined)} /> : null}
        {goal.status === 'given' ? <TextLink label="Reopen" onPress={() => given(false).catch(() => undefined)} /> : null}
      </View>
    </Card>
  );
}

/** Family goals: the parent's own long-term goals, tracked by the game. */
export default function FamilyGoals() {
  const { goals, loading, error, refresh } = useFamilyGoals();
  const kids = usePlayers();
  const chores = useChores();
  const { dayId } = useToday();
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [showDone, setShowDone] = useState(false);
  const open = useMemo(() => goals.filter((g) => g.status !== 'given'), [goals]);
  const done = useMemo(() => goals.filter((g) => g.status === 'given'), [goals]);

  if (editing) {
    return (
      <Scene>
        <Editor
          initial={editing.draft}
          goalId={editing.id}
          kids={kids.data}
          chores={chores.data}
          onDone={() => {
            setEditing(null);
            refresh().catch(() => undefined);
          }}
        />
      </Scene>
    );
  }

  return (
    <Scene>
      <Title>Family goals</Title>
      <TextLink label="Back" onPress={() => router.back()} />
      <Body>
        Set a big goal in your own words, like a game console after 100 big chores or new running shoes after 30 days of exercise. The game keeps count, and only grown-ups see the words.
      </Body>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      <BigButton
        label="New goal"
        icon="🎯"
        disabled={open.length >= GOAL_LIMITS.active}
        onPress={() => setEditing({ id: null, draft: { ...EMPTY, memberIds: kids.data.length === 1 && kids.data[0] ? [kids.data[0].id] : [] } })}
      />
      {open.length >= GOAL_LIMITS.active ? <Body>{`You have ${GOAL_LIMITS.active} goals going. Finish or delete one to add another.`}</Body> : null}
      {loading ? <Body>Loading goals...</Body> : null}
      {!loading && goals.length === 0 ? (
        <EmptyState art="🎯" title="Dream up a family goal" body="Something big to work toward together, like pizza night after 50 chores. Make one below." />
      ) : null}
      {open.map((g) => (
        <GoalCard key={g.id} goal={g} kids={kids.data} chores={chores.data} today={dayId} onEdit={() => setEditing({ id: g.id, draft: draftOf(g) })} onChanged={refresh} />
      ))}
      {done.length > 0 ? (
        <>
          <SectionTitle>{`Finished (${done.length})`}</SectionTitle>
          <TextLink label={showDone ? 'Hide finished goals' : 'Show finished goals'} onPress={() => setShowDone((v) => !v)} />
          {showDone
            ? done.map((g) => (
                <GoalCard key={g.id} goal={g} kids={kids.data} chores={chores.data} today={dayId} onEdit={() => setEditing({ id: g.id, draft: draftOf(g) })} onChanged={refresh} />
              ))
            : null}
        </>
      ) : null}
    </Scene>
  );
}

const styles = StyleSheet.create({
  goalTitle: { fontSize: font.large, fontFamily: fonts.heavy, color: colors.ink },
  meta: { fontSize: font.small, color: colors.inkSoft, fontFamily: fonts.body, marginVertical: space.xs },
  actions: { flexDirection: 'row', gap: space.lg, marginTop: space.xs },
});
