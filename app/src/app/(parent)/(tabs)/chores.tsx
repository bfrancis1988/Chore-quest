import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { ParentHeader, ParentPhoneOnly } from '@/components/ParentHeader';
import { Scene } from '@/components/Scene';
import { Card, Notice, SectionTitle } from '@/components/ui';
import { scheduleLabel } from '@/lib/completion';
import { recordError } from '@/lib/crash';
import { deleteChore, setChoreActive } from '@/lib/data';
import { friendlyError } from '@/lib/errors';
import { useChores, useFid, usePlayers } from '@/lib/hooks';
import type { Chore } from '@/lib/models';
import { useSession } from '@/lib/session';
import { colors, font, fonts, radius, space, touch } from '@/theme/theme';
import { EmptyState } from '@/components/EmptyState';

/** Chores: list, pause/resume, delete, and add (starter packs or custom). */
export default function Chores() {
  const fid = useFid();
  const role = useSession((s) => s.role);
  const chores = useChores();
  const kids = usePlayers();
  const [error, setError] = useState<string | null>(null);
  const canEdit = role === 'parent';

  const kidName = useMemo(() => new Map(kids.data.map((k) => [k.id, k.nickname])), [kids.data]);
  const sorted = useMemo(
    () => [...chores.data].sort((a, b) => Number(b.active) - Number(a.active) || a.title.localeCompare(b.title)),
    [chores.data],
  );

  const run = (fn: () => Promise<void>, label: string) => {
    setError(null);
    fn().catch((e: unknown) => {
      recordError(e, label);
      setError(friendlyError(e));
    });
  };

  const confirmDelete = (c: Chore) => {
    if (!fid) return;
    Alert.alert('Delete chore?', `"${c.title}" will be removed. Rewards already earned stay.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => run(() => deleteChore(fid, c.id), 'chores.delete') },
    ]);
  };

  return (
    <Scene>
      <ParentHeader title="Chores" />
      {canEdit ? (
        <BigButton label="Add chores" icon="➕" tone="royal" onPress={() => router.push('/chore-new')} />
      ) : (
        <ParentPhoneOnly what="add or change chores" />
      )}
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {sorted.length === 0 ? (
        <EmptyState
          art="📜"
          title="Your quest board is ready"
          body="Add a few chores or goals and your kids' heroes can start leveling up."
          action={{ label: 'Add your first quests', icon: '➕', onPress: () => router.push('/chore-new') }}
        />
      ) : null}
      <SectionTitle>Quests ({sorted.filter((c) => c.active).length} active)</SectionTitle>
      {sorted.map((c) => (
        <Card key={c.id} style={!c.active ? styles.paused : undefined}>
          <View style={styles.row}>
            <View style={styles.medal}>
              <Text style={styles.icon}>{c.icon}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{c.title}</Text>
              <Text style={styles.meta}>
                {'⭐'.repeat(c.difficulty)} · {scheduleLabel(c.schedule)}
                {c.autoApprove ? ' · auto-approve' : ''}
                {!c.active ? ' · paused' : ''}
              </Text>
              <Text style={styles.meta}>
                For: {c.assignees.map((id) => kidName.get(id) ?? '?').join(', ') || 'nobody yet'}
              </Text>
            </View>
          </View>
          {canEdit && fid ? (
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${c.active ? 'Pause' : 'Resume'} ${c.title}`}
                onPress={() => run(() => setChoreActive(fid, c.id, !c.active), 'chores.toggle')}
                style={styles.action}
              >
                <Text style={styles.actionText}>{c.active ? 'Pause' : 'Resume'}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit ${c.title}`}
                onPress={() => router.push({ pathname: '/chore-new', params: { id: c.id } })}
                style={styles.action}
              >
                <Text style={styles.actionText}>Edit</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Delete ${c.title}`}
                onPress={() => confirmDelete(c)}
                style={styles.action}
              >
                <Text style={styles.actionText}>Delete</Text>
              </Pressable>
            </View>
          ) : null}
        </Card>
      ))}
    </Scene>
  );
}

const styles = StyleSheet.create({
  paused: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  medal: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.royalLight,
    borderWidth: 3,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { fontFamily: fonts.body, fontSize: 32 },
  title: { fontSize: font.large, fontFamily: fonts.heavy, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: font.small, color: colors.inkSoft },
  actions: { flexDirection: 'row', gap: space.sm, justifyContent: 'flex-end' },
  action: {
    minHeight: touch.parent - 4,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.parchmentEdge,
    backgroundColor: colors.parchment,
    justifyContent: 'center',
  },
  actionText: { fontSize: font.body, fontFamily: fonts.bold, color: colors.ink },
});
