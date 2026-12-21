import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { PinPad } from '@/components/PinPad';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { errorCode, friendlyError } from '@/lib/errors';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/**
 * A plain grown-up PIN check (Brad, Dec 21): kids pick their own hero freely, but picking a
 * grown-up's hero needs the family PIN, so a kid can't tap Done on a parent's goals. "Not now" closes it.
 */
export function PinCheckSheet({
  visible,
  title,
  body,
  onClose,
  onVerified,
}: {
  visible: boolean;
  title: string;
  body: string;
  onClose: () => void;
  onVerified: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) setError(null);
  }, [visible]);

  const submit = async (pin: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const { ok } = await api.verifyPin({ pin });
      if (!ok) {
        setError('That PIN is not right. Try again.');
        return false;
      }
      onVerified();
      return true;
    } catch (e: unknown) {
      const code = errorCode(e);
      if (code !== 'permission-denied' && code !== 'resource-exhausted') recordError(e, 'kid.pinCheck');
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
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
          <PinPad title="Grown-up PIN" onComplete={submit} busy={busy} error={error} />
          <BigButton label="Not now" tone="parchment" onPress={onClose} />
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
