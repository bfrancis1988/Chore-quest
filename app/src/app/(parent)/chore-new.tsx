import { DIFFICULTIES, choreReward, type ChoreSchedule, type Difficulty, type Weekday } from '@chore-legends/engine';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { Scene } from '@/components/Scene';
import { StarterPackPicker } from '@/components/StarterPackPicker';
import { Body, Card, Chip, ChipRow, Field, Notice, SectionTitle, TextLink, Title, Toggle } from '@/components/ui';
import { weekdayShort } from '@/lib/completion';
import { recordError } from '@/lib/crash';
import { addChore, updateChore } from '@/lib/data';
import { friendlyError } from '@/lib/errors';
import { useChores, useFamily, useFid, usePlayers } from '@/lib/hooks';
import { colors, fonts, radius, space } from '@/theme/theme';

// Goal ideas for kids (Brad, Dec 20: kids don't move around as much; not just chores). Tapping one
// fills in the name, icon and size. They are ordinary quests: still approved by a grown-up.
const GOAL_IDEAS: readonly { group: string; items: readonly { title: string; icon: string; difficulty: Difficulty }[] }[] = [
  {
    group: 'Move',
    items: [
      { title: 'Play outside 30 minutes', icon: '🌳', difficulty: 2 },
      { title: 'Ride my bike', icon: '🚲', difficulty: 2 },
      { title: '20 jumping jacks', icon: '🤸', difficulty: 1 },
      { title: 'Dance party', icon: '💃', difficulty: 1 },
    ],
  },
  {
    group: 'Learn',
    items: [
      { title: 'Read a book', icon: '📚', difficulty: 2 },
      { title: 'Practice spelling words', icon: '✏️', difficulty: 2 },
      { title: 'Practice my instrument', icon: '🎹', difficulty: 3 },
    ],
  },
  {
    group: 'Family time',
    items: [
      { title: 'Help cook dinner', icon: '🍳', difficulty: 3 },
      { title: 'Family walk', icon: '👟', difficulty: 2 },
      { title: 'Play a board game together', icon: '🎲', difficulty: 1 },
    ],
  },
  {
    group: 'Me time',
    items: [
      { title: 'Draw a picture', icon: '🎨', difficulty: 1 },
      { title: 'Build something', icon: '🧱', difficulty: 2 },
      { title: 'Quiet reading time', icon: '🛋️', difficulty: 1 },
    ],
  },
];

const ICONS = ['🛏️', '🧸', '🐶', '🪥', '🧺', '🍽️', '🪴', '🧦', '🧹', '📚', '🍴', '🗑️', '👕', '🧽', '🚗', '🍳', '🎹', '🏃', '🐱', '⭐'];
const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 0];
const SCHEDULE_TYPES: readonly ChoreSchedule['type'][] = ['daily', 'weekly', 'once'];
const SCHEDULE_LABEL: Record<ChoreSchedule['type'], string> = { daily: 'Daily', weekly: 'Weekly', once: 'Just once' };

/** Add chores from a starter pack, or make / edit a custom chore. */
export default function ChoreNew() {
  const params = useLocalSearchParams<{ id?: string }>();
  const editId = typeof params.id === 'string' ? params.id : null;
  const fid = useFid();
  const kids = usePlayers();
  const chores = useChores();
  const family = useFamily();
  const editing = useMemo(() => chores.data.find((c) => c.id === editId) ?? null, [chores.data, editId]);

  const [mode, setMode] = useState<'starter' | 'custom'>(editId ? 'custom' : 'starter');
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState('⭐');
  const [difficulty, setDifficulty] = useState<Difficulty>(2);
  const [type, setType] = useState<ChoreSchedule['type']>('daily');
  const [days, setDays] = useState<Weekday[]>([]);
  const [assignees, setAssignees] = useState<string[]>([]);
  const [autoApprove, setAutoApprove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) {
      setAutoApprove(family.data?.settings.autoApproveDefault ?? false);
      return;
    }
    setTitle(editing.title);
    setIcon(editing.icon);
    setDifficulty(editing.difficulty);
    setType(editing.schedule.type);
    setDays([...(editing.schedule.days ?? [])]);
    setAssignees([...editing.assignees]);
    setAutoApprove(editing.autoApprove);
  }, [editing, family.data?.settings.autoApproveDefault]);

  const toggleIn = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const save = async () => {
    if (!fid) return;
    setBusy(true);
    setError(null);
    const input = {
      title,
      icon,
      difficulty,
      assignees,
      autoApprove,
      schedule: type === 'once' ? { type } : { type, days },
    };
    try {
      if (editing) await updateChore(fid, editing.id, input);
      else await addChore(fid, input);
      router.back();
    } catch (e: unknown) {
      recordError(e, 'chores.save');
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const reward = choreReward(difficulty);

  return (
    <Scene>
      <Title>{editing ? 'Edit chore' : 'Add chores'}</Title>
      <TextLink label="Back" onPress={() => router.back()} />
      {!editing ? (
        <ChipRow>
          <Chip label="Starter packs" selected={mode === 'starter'} onPress={() => setMode('starter')} />
          <Chip label="Custom chore" selected={mode === 'custom'} onPress={() => setMode('custom')} />
        </ChipRow>
      ) : null}

      {mode === 'starter' && fid ? (
        <StarterPackPicker fid={fid} kids={kids.data} onSaved={() => router.back()} />
      ) : (
        <>
          <Card>
            {!editing ? (
              <>
                <SectionTitle>Goal ideas</SectionTitle>
                <Body>Not just chores: tap an idea to fill it in, then change anything you like.</Body>
                {GOAL_IDEAS.map((g) => (
                  <View key={g.group} style={{ gap: 6 }}>
                    <Body style={{ fontFamily: fonts.heavy }}>{g.group}</Body>
                    <ChipRow>
                      {g.items.map((it) => (
                        <Chip
                          key={it.title}
                          label={it.title}
                          icon={it.icon}
                          selected={title === it.title}
                          onPress={() => {
                            setTitle(it.title);
                            setIcon(it.icon);
                            setDifficulty(it.difficulty);
                          }}
                        />
                      ))}
                    </ChipRow>
                  </View>
                ))}
              </>
            ) : null}
            <Field label="Quest name" value={title} onChangeText={setTitle} maxLength={40} placeholder="Feed the fish" />
            <SectionTitle>Icon</SectionTitle>
            <View style={styles.icons}>
              {ICONS.map((i) => (
                <Pressable
                  key={i}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: icon === i }}
                  accessibilityLabel={`Icon ${i}`}
                  onPress={() => setIcon(i)}
                  style={[styles.iconBtn, icon === i && styles.iconOn]}
                >
                  <Text style={{ fontFamily: fonts.body, fontSize: 26 }}>{i}</Text>
                </Pressable>
              ))}
            </View>
          </Card>
          <Card>
            <SectionTitle>How big is it?</SectionTitle>
            <ChipRow>
              {DIFFICULTIES.map((d) => (
                <Chip
                  key={d}
                  label={'⭐'.repeat(d)}
                  accessibilityLabel={`Difficulty ${d} of 5`}
                  selected={difficulty === d}
                  onPress={() => setDifficulty(d)}
                />
              ))}
            </ChipRow>
            <Body>
              Pays {reward.xp} XP, {reward.gold} Gold and {reward.stars} Stars.
            </Body>
          </Card>
          <Card>
            <SectionTitle>When?</SectionTitle>
            <ChipRow>
              {SCHEDULE_TYPES.map((t) => (
                <Chip key={t} label={SCHEDULE_LABEL[t]} selected={type === t} onPress={() => setType(t)} />
              ))}
            </ChipRow>
            {type !== 'once' ? (
              <>
                <Body>{type === 'daily' ? 'Which days? (none = every day)' : 'Suggested day (optional)'}</Body>
                <ChipRow>
                  {WEEKDAYS.map((d) => (
                    <Chip
                      key={d}
                      label={weekdayShort(d)}
                      selected={days.includes(d)}
                      onPress={() => setDays((prev) => toggleIn(prev, d))}
                    />
                  ))}
                </ChipRow>
              </>
            ) : null}
          </Card>
          <Card>
            <SectionTitle>Who?</SectionTitle>
            <ChipRow>
              {kids.data.map((k) => (
                <Chip
                  key={k.id}
                  label={k.nickname}
                  selected={assignees.includes(k.id)}
                  onPress={() => setAssignees((prev) => toggleIn(prev, k.id))}
                />
              ))}
            </ChipRow>
            <Toggle label="Auto-approve (no check needed)" value={autoApprove} onValueChange={setAutoApprove} />
          </Card>
          {error ? <Notice tone="warn">{error}</Notice> : null}
          <BigButton
            label={editing ? 'Save chore' : 'Add chore'}
            icon="📜"
            tone="royal"
            busy={busy}
            disabled={busy || title.trim().length === 0 || assignees.length === 0}
            onPress={save}
          />
        </>
      )}
    </Scene>
  );
}

const styles = StyleSheet.create({
  icons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  iconBtn: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.parchmentDeep,
    backgroundColor: colors.white,
  },
  iconOn: { borderColor: colors.royal, backgroundColor: colors.royalLight },
});
