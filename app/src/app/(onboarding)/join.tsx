import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Scene } from '@/components/Scene';
import { Body, Card, Notice, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { refreshClaims, signInDevice } from '@/lib/auth';
import { recordError } from '@/lib/crash';
import { errorCode, friendlyError } from '@/lib/errors';
import { isValidPairingCode, normalizePairingCode } from '@/lib/policy';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/**
 * "Join my family": this device signs in anonymously and pairs with the 6-character code
 * a parent shows under Family > Pair a device. Opening chorelegends://join?code=ABC123
 * (the QR code) pre-fills it.
 */
export default function Join() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(() => normalizePairingCode(typeof params.code === 'string' ? params.code : ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid = isValidPairingCode(code);

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInDevice();
      await api.redeemPairingCode({ code });
      // Claims {fid, role:'device'} were just added: refresh so they apply now.
      await refreshClaims();
      router.replace('/pick-hero');
    } catch (e: unknown) {
      if (errorCode(e) !== 'not-found') recordError(e, 'join.redeem');
      setError(errorCode(e) === 'not-found' ? 'That code did not work. Ask a parent for a new one.' : friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Scene variant="kid" contentStyle={{ paddingTop: space.xxl * 2 }}>
      <Title kid>Join my family</Title>
      <Card>
        <Body>On a parent's phone open Family, then Pair a device. Type the code you see.</Body>
        <ReadAloudButton
          text="Ask a grown-up to open Family, then Pair a device, on their phone. Then type the code."
          accessibilityLabel="Read the instructions out loud"
          size={48}
        />
        <TextInput
          accessibilityLabel="Pairing code, 6 letters or numbers"
          value={code}
          onChangeText={(t) => setCode(normalizePairingCode(t).slice(0, 6))}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={8}
          placeholder="ABC123"
          placeholderTextColor={colors.fogDark}
          style={styles.code}
        />
        {error ? <Notice tone="warn">{error}</Notice> : null}
        <BigButton label="Join" icon="🏰" size="kid" busy={busy} disabled={!valid || busy} onPress={join} />
      </Card>
    </Scene>
  );
}

const styles = StyleSheet.create({
  code: {
    fontSize: font.giant,
    fontFamily: fonts.black,
    letterSpacing: 8,
    textAlign: 'center',
    color: colors.royalDark,
    backgroundColor: colors.parchment,
    borderWidth: 3,
    borderColor: colors.gold,
    borderRadius: radius.lg,
    paddingVertical: space.md,
  },
});
