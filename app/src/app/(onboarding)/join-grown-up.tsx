import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { Scene } from '@/components/Scene';
import { StoryHeader } from '@/components/StoryHeader';
import { Body, Card, Field, Notice, TextLink } from '@/components/ui';
import { api } from '@/lib/api';
import { refreshClaims } from '@/lib/auth';
import { recordError } from '@/lib/crash';
import { errorCode, friendlyError } from '@/lib/errors';
import { isValidPairingCode, normalizePairingCode } from '@/lib/policy';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/**
 * A grown-up joins an existing family with the invite code another parent made under Family >
 * Invite a grown-up (Brad, Dec 21). They are already signed in with their own account.
 */
export default function JoinGrownUp() {
  const [code, setCode] = useState('');
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = isValidPairingCode(code) && nickname.trim().length > 0;

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.redeemGrownUpInvite({ code, nickname: nickname.trim() });
      // Parent claims were just added: refresh so they apply now.
      await refreshClaims();
      router.replace('/today');
    } catch (e: unknown) {
      const c = errorCode(e);
      if (c !== 'not-found' && c !== 'failed-precondition') recordError(e, 'onboarding.redeemGrownUpInvite');
      setError(
        c === 'not-found'
          ? 'That code did not work. Ask for a new one under Family, Invite a grown-up.'
          : c === 'failed-precondition'
            ? 'That code expired or was already used. Ask for a new one.'
            : friendlyError(e),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Scene>
      <StoryHeader title="Join your family" subtitle="Use the invite code from the other grown-up's phone." />
      <Card>
        <Body>On their phone it's under Family, then Invite a grown-up.</Body>
        <TextInput
          accessibilityLabel="Invite code, 6 letters or numbers"
          value={code}
          onChangeText={(t) => setCode(normalizePairingCode(t).slice(0, 6))}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={8}
          placeholder="ABC123"
          placeholderTextColor={colors.fogDark}
          style={styles.code}
        />
        <Field label="Your nickname" value={nickname} onChangeText={setNickname} placeholder="Mom, Dad, Grandma..." maxLength={20} />
        {error ? <Notice tone="warn">{error}</Notice> : null}
        <BigButton label="Join the family" icon="👪" tone="royal" busy={busy} disabled={!ready || busy} onPress={join} />
      </Card>
      <TextLink label="Back: make a new family instead" onPress={() => router.replace('/create-family')} />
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
