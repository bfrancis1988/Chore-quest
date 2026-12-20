import { router } from 'expo-router';
import { gearName, type ItemDrop } from '@chore-legends/engine';

import { GearIcon } from '@/components/GearIcon';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';

import { EmptyState } from '@/components/EmptyState';
import { ApprovePinSheet } from '@/components/ApprovePinSheet';
import { BigButton } from '@/components/BigButton';
import { EventCards, MysteryGoals, eventSpeech } from '@/components/EventCards';
import { IconCard } from '@/components/IconCard';
import { GrownUpApprove } from '@/components/GrownUpApprove';
import { KidScreen } from '@/components/KidScreen';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Notice, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { chorePeriod, completionId, isChoreDueToday } from '@/lib/completion';
import { recordError } from '@/lib/crash';
import { submitCompletion } from '@/lib/data';
import { kidFriendlyError } from '@/lib/errors';
import { useGoalBars } from '@/lib/familyGoals';
import { useActiveEvent, useChores, useCompletionsForPeriods, useFid, useLoopStatus, useRedemptions, useRewards, useTimeZone, useToday } from '@/lib/hooks';
import type { Chore, Completion, Hero, Member } from '@/lib/models';
import { readAloud } from '@/lib/speech';
import { colors, font, fonts, space } from '@/theme/theme';

type QuestState = 'todo' | 'pending' | 'approved' | 'rejected';

const STATE_TEXT: Record<Exclude<QuestState, 'todo'>, string> = {
  pending: '⏳ Waiting for a grown-up',
  approved: '✅ Done! Great job!',
  rejected: '🌱 Not quite yet. Give it another go!',
};

function QuestCard({
  chore,
  state,
  chest,
  grownUp = false,
  onDone,
}: {
  chore: Chore;
  state: QuestState;
  chest: ItemDrop | null;
  /** A grown-up's own goal: a plain Done, approved at once. */
  grownUp?: boolean;
  onDone: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const scale = useSharedValue(1);
  const bounce = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const stars = '⭐'.repeat(chore.difficulty);

  const press = async () => {
    setBusy(true);
    try {
      await onDone();
      scale.value = withSequence(withSpring(1.08), withSpring(1));
      readAloud('Great job! Show a grown-up.');
    } catch {
      // The board shows a gentle message.
    } finally {
      setBusy(false);
    }
  };

  return (
    <Animated.View style={bounce}>
      <IconCard
        icon={chore.icon}
        title={chore.title}
        subtitle={stars}
        done={state === 'approved'}
        tint={state === 'approved' ? colors.leafLight : colors.parchment}
        accessibilityLabel={`${chore.title}. ${state === 'todo' ? 'Not done yet' : STATE_TEXT[state]}`}
        corner={
          <ReadAloudButton
            text={`${chore.title}. ${state === 'todo' ? 'When you finish, tap I did it!' : STATE_TEXT[state].slice(2)}`}
            accessibilityLabel={`Read ${chore.title} out loud`}
            size={52}
          />
        }
      >
        {state === 'rejected' ? <Text style={styles.state}>{STATE_TEXT.rejected}</Text> : null}
        {state === 'todo' || state === 'rejected' ? (
          <BigButton
            label={grownUp ? 'Done!' : state === 'rejected' ? 'I did it now!' : 'I did it!'}
            icon="🙌"
            tone="leaf"
            size="kid"
            busy={busy}
            disabled={busy}
            accessibilityLabel={`I did it: ${chore.title}`}
            onPress={press}
          />
        ) : (
          <Text style={styles.state}>{grownUp && state === 'pending' ? '⏳ Counting it…' : STATE_TEXT[state]}</Text>
        )}
        {state === 'approved' && chest ? (
          <View style={styles.chest} accessible accessibilityLabel={`Treasure chest! You found a ${gearName(chest.slot, chest.tier)}`}>
            <GearIcon slot={chest.slot} tier={chest.tier} size={44} />
            <Text style={styles.state}>🎁 Treasure chest! {gearName(chest.slot, chest.tier)}</Text>
          </View>
        ) : null}
      </IconCard>
    </Animated.View>
  );
}

function StarChest({ kid, hero }: { kid: Member; hero: Hero | null }) {
  const rewards = useRewards();
  const redemptions = useRedemptions();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const active = rewards.data.filter((r) => r.active).sort((a, b) => a.starCost - b.starCost);
  const waiting = new Set(
    redemptions.data.filter((r) => r.memberId === kid.id && r.status === 'requested').map((r) => r.rewardId),
  );
  const stars = hero?.stars ?? 0;
  if (active.length === 0) return null;

  const ask = async (rewardId: string) => {
    setBusy(rewardId);
    setError(null);
    try {
      await api.requestReward({ memberId: kid.id, rewardId });
      readAloud('Asked! A grown-up will look soon.');
    } catch (e: unknown) {
      recordError(e, 'kid.requestReward');
      setError(kidFriendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ gap: space.md }}>
      <Title kid>Star Chest</Title>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {active.map((r) => {
        const enough = stars >= r.starCost;
        const isWaiting = waiting.has(r.id);
        return (
          <IconCard
            key={r.id}
            icon={r.icon}
            title={r.title}
            subtitle={`${r.starCost} ⭐`}
            accessibilityLabel={`${r.title}, needs ${r.starCost} stars`}
            corner={<ReadAloudButton text={`${r.title}. It needs ${r.starCost} stars.`} size={52} />}
          >
            {isWaiting ? (
              <Text style={styles.state}>⏳ Asked! Waiting for a grown-up</Text>
            ) : enough ? (
              <BigButton
                label="Ask for it!"
                icon="🎁"
                tone="gold"
                size="kid"
                busy={busy === r.id}
                disabled={busy !== null}
                accessibilityLabel={`Ask for ${r.title}`}
                onPress={() => ask(r.id)}
              />
            ) : (
              <Text style={styles.state}>
                {r.starCost - stars} more ⭐ to go!
              </Text>
            )}
          </IconCard>
        );
      })}
    </View>
  );
}

function QuestBoard({ kid, hero }: { kid: Member; hero: Hero | null }) {
  const fid = useFid();
  const tz = useTimeZone();
  const { now } = useToday();
  const chores = useChores();
  const [error, setError] = useState<string | null>(null);
  const [askIds, setAskIds] = useState<string[] | null>(null);
  const [cheer, setCheer] = useState<string | null>(null);

  const mine = useMemo(
    () =>
      chores.data
        .filter((c) => c.active && c.assignees.includes(kid.id) && isChoreDueToday(c, now, tz))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [chores.data, kid.id, now, tz],
  );
  const periods = useMemo(
    () => mine.map((c) => chorePeriod(c, now, tz)).filter((p): p is string => p !== null),
    [mine, now, tz],
  );
  const completions = useCompletionsForPeriods(periods);
  const byId = useMemo(() => new Map<string, Completion>(completions.data.map((c) => [c.id, c])), [completions.data]);

  const stateOf = (c: Chore): QuestState => {
    const period = chorePeriod(c, now, tz);
    if (!period) return 'todo';
    return byId.get(completionId(c.id, kid.id, period))?.status ?? 'todo';
  };

  const chestOf = (c: Chore): ItemDrop | null => {
    const period = chorePeriod(c, now, tz);
    return period ? (byId.get(completionId(c.id, kid.id, period))?.chest ?? null) : null;
  };

  const visible = mine.filter((c) => !(c.schedule.type === 'once' && stateOf(c) === 'approved'));
  const todo = visible.filter((c) => { const s = stateOf(c); return s === 'todo' || s === 'rejected'; }).length;
  const intro =
    visible.length === 0
      ? 'No quests today. Time for an adventure!'
      : todo === 0
        ? 'All quests done! You are a legend!'
        : `You have ${todo} quest${todo === 1 ? '' : 's'} today.`;

  useEffect(() => setError(null), [kid.id]);

  const done = async (c: Chore) => {
    const period = chorePeriod(c, Date.now(), tz);
    if (!fid || !period) return;
    setError(null);
    try {
      await submitCompletion(fid, c.id, kid.id, period);
      // Brad, Dec 20: every kid quest needs a grown-up, so the PIN pad comes up right away.
      // Auto-approve chores are approved by the server already, so they skip it.
      if (!c.autoApprove && kid.role !== 'parent') setAskIds([completionId(c.id, kid.id, period)]);
      // A grown-up's own goal is approved by the server right away (no PIN).
    } catch (e: unknown) {
      recordError(e, 'kid.submitCompletion');
      setError(kidFriendlyError(e));
      throw e;
    }
  };

  const pendingIds = mine.flatMap((c) => {
    const period = chorePeriod(c, now, tz);
    if (!period) return [];
    const id = completionId(c.id, kid.id, period);
    return byId.get(id)?.status === 'pending' ? [id] : [];
  });

  const event = useActiveEvent();
  const loops = useLoopStatus(kid.id);
  const goalBars = useGoalBars(kid.id);
  const spoken = loops ? `${intro} ${eventSpeech(loops)}`.trim() : intro;

  return (
    <>
      <View style={styles.titleRow}>
        <Title kid>Quest Board</Title>
        <ReadAloudButton text={spoken} accessibilityLabel="Read today's quests out loud" />
      </View>
      <Text style={styles.intro}>{intro}</Text>
      {visible.length === 0 ? (
        <EmptyState
          art="🗺️"
          title="Free day, hero!"
          body="Ask a grown-up for a quest, or go explore the islands."
          action={{ label: 'Go on an adventure', icon: '⛵', onPress: () => router.push('/adventure') }}
        />
      ) : null}
      {event ? (
        <Notice tone="ok">
          {`🎉 ${event.name}${event.message ? `: ${event.message}` : ''}`}
        </Notice>
      ) : null}
      {loops ? <EventCards status={loops} /> : null}
      <MysteryGoals bars={goalBars} />
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {visible.map((c) => (
        <QuestCard key={c.id} chore={c} state={stateOf(c)} chest={chestOf(c)} grownUp={kid.role === 'parent'} onDone={() => done(c)} />
      ))}
      {cheer ? <Notice tone="ok">{cheer}</Notice> : null}
      <GrownUpApprove pendingIds={pendingIds} kidName={kid.nickname} />
      <ApprovePinSheet
        ids={askIds}
        onClose={() => setAskIds(null)}
        onApproved={() => {
          setAskIds(null);
          setCheer(`Approved! Great job, ${kid.nickname}!`);
        }}
      />
      <StarChest kid={kid} hero={hero} />
    </>
  );
}

/** Quest board: today's chores as big icon cards with read-aloud and "I did it!". */
export default function Quests() {
  return <KidScreen>{(kid, hero) => <QuestBoard kid={kid} hero={hero} />}</KidScreen>;
}

const styles = StyleSheet.create({
  chest: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.md },
  intro: { fontSize: font.large, fontFamily: fonts.heavy, color: colors.ink, textAlign: 'center' },
  state: { fontSize: font.large, fontFamily: fonts.heavy, color: colors.ink, textAlign: 'center' },
});
