import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { PinPad } from '@/components/PinPad';
import { Notice } from '@/components/ui';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { errorCode, friendlyError } from '@/lib/errors';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/**
 * On the kid's quest board: a grown-up types the family PIN right here and every chore this kid is
 * waiting on gets approved, so the kid keeps playing without anyone switching to parent mode.
 * The PIN is always checked with verifyPin (same lockout as the unlock screen), then decideCompletions runs.
 */
export function GrownUpApprove({ pendingIds, kidName }: { pendingIds: readonly string[]; kidName: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  if (pendingIds.length === 0 && done === null) return null;

  const submit = async (pin: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      // Check the PIN first: on a parent's own phone in kid mode the caller is the parent account,
      // and the server skips the PIN for parents, so without this any 4 digits would approve.
      const { ok } = await api.verifyPin({ pin });
      if (!ok) {
        setError('That PIN is not right. Try again.');
        return false;
      }
      await api.decideCompletions({ ids: pendingIds, decision: 'approve', pin });
      setDone(pendingIds.length);
      setOpen(false);
      return true;
    } catch (e: unknown) {
      const code = errorCode(e);
      if (code !== 'permission-denied' && code !== 'resource-exhausted') recordError(e, 'kid.grownUpApprove');
      setError(code === 'permission-denied' ? 'That PIN is not right. Try again.' : friendlyError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (done !== null && pendingIds.length === 0) {
    return <Notice tone="ok">{`Approved ${done} quest${done === 1 ? '' : 's'}. Great job, ${kidName}!`}</Notice>;
  }

  return (
    <View style={styles.box}>
      <Text style={styles.title}>
        {pendingIds.length} quest{pendingIds.length === 1 ? '' : 's'} waiting for a grown-up
      </Text>
      {open ? (
        <>
          <PinPad title="Grown-up: enter your PIN to approve" onComplete={submit} busy={busy} error={error} />
          <BigButton label="Not now" tone="parchment" onPress={() => setOpen(false)} />
        </>
      ) : (
        <BigButton
          label="Grown-up: approve"
          icon="🔑"
          tone="gold"
          accessibilityHint="A grown-up types the family PIN to approve these quests"
          onPress={() => {
            setError(null);
            setOpen(true);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.parchment,
    borderRadius: radius.lg,
    borderWidth: 3,
    borderColor: colors.gold,
    padding: space.lg,
    gap: space.md,
  },
  title: { fontFamily: fonts.display, fontSize: font.large, color: colors.royalDark, textAlign: 'center' },
});
