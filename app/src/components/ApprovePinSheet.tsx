import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { PinPad } from '@/components/PinPad';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { errorCode, friendlyError } from '@/lib/errors';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/**
 * Grown-up PIN pop-up over the kid's quest board (Brad, Dec 20): when a kid taps "I did it!" the PIN
 * pad comes up so a grown-up nearby can approve on the spot. "Not now" closes it and the quest just
 * waits for a grown-up (Today tab, or the "Grown-up: approve" box), so a kid can't get stuck or cheat.
 * The PIN is always checked with verifyPin first: on a parent's own phone the server skips the PIN
 * for parent accounts, so without this any 4 digits would approve.
 */
export function ApprovePinSheet({
  ids,
  onClose,
  onApproved,
}: {
  /** Completion ids to approve; null or empty hides the sheet. */
  ids: readonly string[] | null;
  onClose: () => void;
  onApproved: (count: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const visible = ids !== null && ids.length > 0;

  useEffect(() => {
    if (visible) setError(null);
  }, [visible]);

  const submit = async (pin: string): Promise<boolean> => {
    if (!ids || ids.length === 0) return false;
    setBusy(true);
    setError(null);
    try {
      const { ok } = await api.verifyPin({ pin });
      if (!ok) {
        setError('That PIN is not right. Try again.');
        return false;
      }
      await api.decideCompletions({ ids, decision: 'approve', pin });
      onApproved(ids.length);
      return true;
    } catch (e: unknown) {
      const code = errorCode(e);
      if (code !== 'permission-denied' && code !== 'resource-exhausted') recordError(e, 'kid.approvePin');
      setError(code === 'permission-denied' ? 'That PIN is not right. Try again.' : friendlyError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.dim}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Grown-up check</Text>
          <Text style={styles.body}>Show a grown-up! They type the family PIN to approve.</Text>
          <PinPad title="Grown-up PIN" onComplete={submit} busy={busy} error={error} />
          <BigButton label="Not now" tone="parchment" accessibilityHint="Close. The quest waits for a grown-up." onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(26, 49, 120, 0.55)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.parchment,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 5,
    borderColor: colors.gold,
    padding: space.xl,
    paddingBottom: space.xxl,
    gap: space.md,
  },
  title: { fontFamily: fonts.display, fontSize: font.title, color: colors.royalDark, textAlign: 'center' },
  body: { fontFamily: fonts.bold, fontSize: font.body, color: colors.ink, textAlign: 'center' },
});
