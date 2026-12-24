import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { ParentHeader, ParentPhoneOnly } from '@/components/ParentHeader';
import { Scene } from '@/components/Scene';
import { SupportAdButton } from '@/components/SupportAdButton';
import { Body, Card, Field, Notice, SectionTitle, TextLink, Toggle } from '@/components/ui';
import { api } from '@/lib/api';
import { deleteOwnAccount, signOut } from '@/lib/auth';
import { recordError } from '@/lib/crash';
import { friendlyError } from '@/lib/errors';
import { useAppConfig, useFamily, useFamilyPassOn, usePremium } from '@/lib/hooks';
import { isValidPin } from '@/lib/policy';
import { isPurchasesAvailable, restorePurchases } from '@/lib/purchases';
import { useSession } from '@/lib/session';
import { playSfx, useSoundSettings } from '@/lib/sound';
import { useTours } from '@/lib/tour';

const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;

/** Settings: Family Pass, PIN, support video (Android, if enabled), privacy, sign out, delete family. */
export default function Settings() {
  const soundOn = useSoundSettings((s) => s.enabled);
  const setSoundOn = useSoundSettings((s) => s.setEnabled);
  const role = useSession((s) => s.role);
  const family = useFamily();
  const premium = usePremium();
  const passOn = useFamilyPassOn();
  const { adsEnabled } = useAppConfig();
  const adsOn = Platform.OS === 'android' && adsEnabled;
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const isParent = role === 'parent';
  const fid = family.data?.id ?? null;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    setInfo(null);
    try {
      await fn();
    } catch (e: unknown) {
      recordError(e, `settings.${key}`);
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const premiumText = (() => {
    const p = family.data?.premium;
    if (!premium || !p) return 'Free plan: Sea 1 and up to 5 rewards. Unlimited kids.';
    if (p.plan === 'lifetime') return 'Family Pass: lifetime. Thank you!';
    const until = p.expiresAt ? new Date(p.expiresAt).toLocaleDateString() : '';
    return `Family Pass (${p.plan ?? 'active'})${until ? ` until ${until}` : ''}. Thank you!`;
  })();

  return (
    <Scene>
      <ParentHeader title="Settings" />
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {info ? <Notice tone="ok">{info}</Notice> : null}

      {passOn ? (
        <Card>
          <SectionTitle>Family Pass</SectionTitle>
          <Body>{premiumText}</Body>
          {!premium && isPurchasesAvailable() ? (
            <BigButton label="See Family Pass" icon="👑" tone="gold" onPress={() => router.push('/paywall')} />
          ) : null}
          {isPurchasesAvailable() && fid ? (
            <TextLink
              label="Restore purchases"
              onPress={() =>
                run('restore', async () => {
                  const ok = await restorePurchases(fid);
                  setInfo(ok ? 'Family Pass restored. It can take a minute to show here.' : 'No Family Pass found for this store account.');
                })
              }
            />
          ) : null}
        </Card>
      ) : null}

      <SupportAdButton />

      <Card>
        <SectionTitle>App tour</SectionTitle>
        <Body>See the quick tour of the grown-up screens again. Each kid's tour shows again too.</Body>
        <BigButton
          label="Show the tour again"
          icon="🧭"
          tone="royal"
          onPress={() => {
            useTours.getState().resetAll();
            router.replace('/today');
          }}
        />
      </Card>

      <Card>
        <SectionTitle>Sound</SectionTitle>
        <Body>Short, quiet sound effects in battles. This setting is for this device only.</Body>
        <Toggle
          label="Battle sounds"
          value={soundOn}
          onValueChange={(on) => {
            setSoundOn(on);
            if (on) playSfx('coin');
          }}
        />
      </Card>

      <Card>
        <SectionTitle>{adsOn ? 'Why there are ads' : 'Ads'}</SectionTitle>
        <Body>
          {adsOn
            ? 'We are sorry about the ads. They help pay for running Chore Legends, so we can keep it free for now. Kids never see them, and you never have to watch one.'
            : 'Kids never see ads. Chore Legends shows no ads.'}{' '}
          We do not use the advertising ID or tracking.
        </Body>
      </Card>

      {isParent ? (
        <Card>
          <SectionTitle>Change parent PIN</SectionTitle>
          <Field label="Current PIN" value={oldPin} onChangeText={(t) => setOldPin(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} secure />
          <Field label="New PIN" value={newPin} onChangeText={(t) => setNewPin(t.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={4} secure />
          <BigButton
            label="Change PIN"
            tone="royal"
            busy={busy === 'pin'}
            disabled={busy !== null || !isValidPin(oldPin) || !isValidPin(newPin)}
            onPress={() =>
              run('pin', async () => {
                await api.setPin({ oldPin, newPin });
                setOldPin('');
                setNewPin('');
                setInfo('PIN changed.');
              })
            }
          />
        </Card>
      ) : (
        <ParentPhoneOnly what="change the PIN" />
      )}

      <Card>
        <SectionTitle>Privacy</SectionTitle>
        <Body>Kids give no email, photos or birthdays. No analytics or tracking. Crash reports only.</Body>
        {PRIVACY_URL ? (
          <TextLink label="Privacy policy" onPress={() => Linking.openURL(PRIVACY_URL).catch(() => undefined)} />
        ) : null}
      </Card>

      {isParent ? (
        <>
          <BigButton label="Sign out" tone="parchment" onPress={() => signOut().then(() => router.replace('/'))} />
          <Card>
            <SectionTitle>Delete family</SectionTitle>
            <Body>
              Deletes all family data, kid profiles, heroes and paired devices. This cannot be undone. Cancel any
              Family Pass subscription in your store account.
            </Body>
            <Field label={`Type "${family.data?.name ?? ''}" to confirm`} value={confirmName} onChangeText={setConfirmName} />
            <BigButton
              label="Delete family forever"
              tone="berry"
              busy={busy === 'delete'}
              disabled={busy !== null || !family.data || confirmName.trim() !== family.data.name}
              onPress={() =>
                run('delete', async () => {
                  await api.deleteFamily({ confirm: confirmName.trim() });
                  await deleteOwnAccount();
                  router.replace('/');
                })
              }
            />
          </Card>
        </>
      ) : null}
    </Scene>
  );
}
