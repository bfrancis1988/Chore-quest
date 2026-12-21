import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { HeroAvatar } from '@/components/HeroAvatar';
import { Body, Card, Field, Notice, SectionTitle } from '@/components/ui';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { errorCode, friendlyError } from '@/lib/errors';
import type { Member } from '@/lib/models';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/**
 * The family's grown-ups (Brad, Dec 21): who has parent access, and a way to take another grown-up out
 * of the family. You can't remove yourself, so a family always keeps a grown-up.
 */
export function GrownUpsCard({ members, myId }: { members: readonly Member[]; myId: string | null }) {
  const grownUps = members.filter((m) => m.role === 'parent');
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const target = grownUps.find((m) => m.id === removingId) ?? null;
  const confirmOk = target !== null && confirm.trim().toLocaleLowerCase() === target.nickname.trim().toLocaleLowerCase();

  const close = () => {
    setRemovingId(null);
    setConfirm('');
    setError(null);
  };

  const remove = async () => {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await api.removeGrownUp({ memberId: target.id, confirm: confirm.trim() });
      setInfo(`${target.nickname} was removed from the family.`);
      close();
    } catch (e: unknown) {
      if (errorCode(e) !== 'failed-precondition') recordError(e, 'family.removeGrownUp');
      setError(errorCode(e) === 'failed-precondition' ? `Type ${target.nickname} exactly to remove.` : friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <SectionTitle>Grown-ups</SectionTitle>
      {info ? <Notice tone="ok">{info}</Notice> : null}
      {grownUps.map((m) => {
        const me = m.id === myId;
        return (
          <View key={m.id} style={styles.row}>
            {m.player ? (
              <HeroAvatar heroClass={m.heroClass} gender={m.gender} grownUp size={48} accessibilityLabel={`${m.nickname}'s hero`} />
            ) : (
              <View style={styles.face}>
                <Text style={styles.faceText}>👤</Text>
              </View>
            )}
            <Text style={styles.name}>
              {m.nickname}
              {me ? ' (you)' : ''}
            </Text>
            {!me && removingId === null ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${m.nickname}`}
                onPress={() => {
                  setRemovingId(m.id);
                  setInfo(null);
                }}
                style={styles.remove}
              >
                <Text style={styles.removeText}>Remove</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}
      {target ? (
        <View style={styles.box}>
          <Text style={styles.warnTitle}>Remove {target.nickname}?</Text>
          <Body>
            {target.nickname} loses parent access (on a phone that's already open it can take up to an hour){target.player ? ', and their hero and progress are deleted' : ''}. They
            can join again later with a new invite code.
          </Body>
          <Field label={`Type ${target.nickname} to confirm`} value={confirm} onChangeText={setConfirm} maxLength={40} autoCapitalize="none" />
          {error ? <Notice tone="warn">{error}</Notice> : null}
          <BigButton label={`Remove ${target.nickname}`} icon="🗑️" tone="berry" busy={busy} disabled={busy || !confirmOk} onPress={remove} />
          <BigButton label="Keep them" tone="parchment" disabled={busy} onPress={close} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  face: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.skyDeep, borderWidth: 3, borderColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  faceText: { fontSize: 24 },
  name: { flex: 1, fontFamily: fonts.heavy, fontSize: font.body, color: colors.ink },
  box: { gap: space.md, marginTop: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.parchment },
  remove: { paddingVertical: space.sm, paddingHorizontal: space.md, borderRadius: 12, borderWidth: 2, borderColor: colors.parchmentEdge, backgroundColor: colors.parchment, minHeight: 44, justifyContent: 'center' },
  removeText: { fontFamily: fonts.heavy, fontSize: font.body, color: colors.berryDark },
  warnTitle: { fontFamily: fonts.display, fontSize: font.title, color: colors.berryDark },
});
