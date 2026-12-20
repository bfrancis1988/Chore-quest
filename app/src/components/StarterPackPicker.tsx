import { starterChoresFor, type AgeBand, type StarterChore } from '@chore-legends/engine';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { Card, Notice, SectionTitle } from '@/components/ui';
import { scheduleLabel } from '@/lib/completion';
import { recordError } from '@/lib/crash';
import { addChores, type ChoreInput } from '@/lib/data';
import { friendlyError } from '@/lib/errors';
import type { Member } from '@/lib/models';
import { colors, font, fonts, radius, space } from '@/theme/theme';

const BANDS: readonly AgeBand[] = ['5-6', '7-9', '10-12'];
const PRESELECT = 4;

const keyOf = (band: AgeBand, c: StarterChore) => `${band}:${c.title}`;

/**
 * Starter chores from the engine (STARTER_CHORES), grouped by the age bands of the family's
 * kids. Each chosen chore is assigned to every kid in that band.
 */
export function StarterPackPicker({
  fid,
  kids,
  onSaved,
  saveLabel = 'Add these chores',
}: {
  fid: string;
  kids: readonly Member[];
  onSaved: () => void;
  saveLabel?: string;
}) {
  const bands = useMemo(() => BANDS.filter((b) => kids.some((k) => k.ageBand === b)), [kids]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => {
    const s = new Set<string>();
    for (const b of BANDS) starterChoresFor(b).slice(0, PRESELECT).forEach((c) => s.add(keyOf(b, c)));
    return s;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (k: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });

  const chosen: ChoreInput[] = bands.flatMap((band) => {
    const assignees = kids.filter((k) => k.ageBand === band).map((k) => k.id);
    return starterChoresFor(band)
      .filter((c) => selected.has(keyOf(band, c)))
      .map((c) => ({
        title: c.title,
        icon: c.icon,
        difficulty: c.difficulty,
        schedule: c.schedule,
        assignees,
        autoApprove: false,
      }));
  });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await addChores(fid, chosen);
      onSaved();
    } catch (e: unknown) {
      recordError(e, 'chores.addStarter');
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  if (bands.length === 0) return <Notice>Add a kid first, then pick their chores.</Notice>;

  return (
    <View style={{ gap: space.lg }}>
      {bands.map((band) => {
        const names = kids.filter((k) => k.ageBand === band).map((k) => k.nickname).join(', ');
        return (
          <Card key={band}>
            <SectionTitle>
              Ages {band}: {names}
            </SectionTitle>
            {starterChoresFor(band).map((c) => {
              const k = keyOf(band, c);
              const on = selected.has(k);
              return (
                <Pressable
                  key={k}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${c.title}, difficulty ${c.difficulty}, ${scheduleLabel(c.schedule)}`}
                  onPress={() => toggle(k)}
                  style={[styles.row, on && styles.rowOn]}
                >
                  <Text style={styles.icon}>{c.icon}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{c.title}</Text>
                    <Text style={styles.meta}>
                      {'⭐'.repeat(c.difficulty)} · {scheduleLabel(c.schedule)}
                    </Text>
                  </View>
                  <Text style={styles.check}>{on ? '✅' : '⬜'}</Text>
                </Pressable>
              );
            })}
          </Card>
        );
      })}
      {error ? <Notice tone="warn">{error}</Notice> : null}
      <BigButton
        label={`${saveLabel} (${chosen.length})`}
        icon="📜"
        tone="royal"
        busy={busy}
        disabled={busy || chosen.length === 0}
        onPress={save}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 56,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
  },
  rowOn: { backgroundColor: colors.leafLight },
  icon: { fontFamily: fonts.body, fontSize: 28 },
  title: { fontSize: font.body, fontFamily: fonts.bold, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: font.small, color: colors.inkSoft },
  check: { fontFamily: fonts.body, fontSize: 22 },
});
