import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PinPad } from '@/components/PinPad';
import { Scene } from '@/components/Scene';
import { Body, TextLink } from '@/components/ui';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { errorCode, friendlyError } from '@/lib/errors';
import { useSession } from '@/lib/session';
import { space } from '@/theme/theme';

/** Parent PIN pad, opened from the lock icon in kid mode. */
export default function Unlock() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (pin: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      const { ok } = await api.verifyPin({ pin });
      if (!ok) {
        setError('That PIN is not right. Try again.');
        return false;
      }
      useSession.getState().unlockParent(pin, Date.now());
      if (router.canDismiss()) router.dismissAll();
      router.replace('/today');
      return true;
    } catch (e: unknown) {
      if (errorCode(e) !== 'resource-exhausted' && errorCode(e) !== 'permission-denied') recordError(e, 'unlock.verifyPin');
      setError(friendlyError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Scene variant="parent" scroll={false} contentStyle={styles.center}>
      <PinPad title="Grown-ups: enter your PIN" onComplete={submit} busy={busy} error={error} />
      <View style={styles.footer}>
        <Body>Kids: tap Back to keep playing.</Body>
        <TextLink label="Back" accessibilityLabel="Back to the game" onPress={() => router.back()} />
      </View>
    </Scene>
  );
}

const styles = StyleSheet.create({
  center: { justifyContent: 'center', alignItems: 'center' },
  footer: { alignItems: 'center', marginTop: space.xl },
});
