import { isValidTimeZone } from '@chore-legends/engine';
import { router } from 'expo-router';
import { useState } from 'react';

import { BigButton } from '@/components/BigButton';
import { Scene } from '@/components/Scene';
import { StoryHeader } from '@/components/StoryHeader';
import { Body, Card, Field, Notice, TextLink } from '@/components/ui';
import { api } from '@/lib/api';
import { refreshClaims, signOut } from '@/lib/auth';
import { recordError } from '@/lib/crash';
import { friendlyError } from '@/lib/errors';
import { isValidPin } from '@/lib/policy';

function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

/** Step 1 of setup: family name, your nickname, a 4-digit PIN and the family time zone. */
export default function CreateFamily() {
  const [familyName, setFamilyName] = useState('');
  const [nickname, setNickname] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [timeZone, setTimeZone] = useState(deviceTimeZone);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tzOk = isValidTimeZone(timeZone.trim());
  const ready =
    familyName.trim().length > 0 && nickname.trim().length > 0 && isValidPin(pin) && pin === pin2 && tzOk;

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.createFamily({
        familyName: familyName.trim(),
        parentNickname: nickname.trim(),
        pin,
        timeZone: timeZone.trim(),
      });
      await refreshClaims();
      router.replace('/add-kids');
    } catch (e: unknown) {
      recordError(e, 'onboarding.createFamily');
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Scene>
      <StoryHeader title="Create your family" subtitle="About 5 minutes to set up. After that, about 1 minute a day." />
      <BigButton
        label="I have an invite code"
        icon="👪"
        tone="gold"
        accessibilityHint="Join a family another grown-up already made"
        onPress={() => router.push('/join-grown-up')}
      />
      {error ? <Notice tone="warn">{error}</Notice> : null}
      <Card>
        <Field label="Family name" value={familyName} onChangeText={setFamilyName} placeholder="The Rivera Family" maxLength={40} />
        <Field label="Your nickname" value={nickname} onChangeText={setNickname} placeholder="Mom, Dad, Grandpa..." maxLength={20} />
      </Card>
      <Card>
        <Body>Pick a 4-digit parent PIN. Kids need it to leave kid mode or approve chores on a shared device.</Body>
        <Field label="PIN" value={pin} onChangeText={(t) => setPin(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} secure />
        <Field label="PIN again" value={pin2} onChangeText={(t) => setPin2(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} secure />
        {pin2.length === 4 && pin !== pin2 ? <Notice tone="warn">The PINs do not match.</Notice> : null}
      </Card>
      <Card>
        <Field label="Time zone" value={timeZone} onChangeText={setTimeZone} autoCapitalize="none" />
        {!tzOk ? <Notice tone="warn">Use a time zone like America/Chicago.</Notice> : null}
        <Body>Days and weeks reset at midnight in this time zone.</Body>
      </Card>
      <BigButton label="Create family" icon="🏰" tone="royal" busy={busy} disabled={!ready || busy} onPress={create} />
      <TextLink label="Use a different account" onPress={() => signOut().then(() => router.replace('/'))} />
    </Scene>
  );
}
