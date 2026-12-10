import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { Body, Card, Notice, SectionTitle } from '@/components/ui';
import { initAdsIfEnabled, showSupportAd } from '@/lib/ads';
import { useAppConfig, useFid, useParentModeActive, useToday } from '@/lib/hooks';
import { canShowSupportAd } from '@/lib/policy';
import { useSession } from '@/lib/session';

/**
 * "Support Chore Legends": one parent-started rewarded video a day, Android only, only when
 * config/app.adsEnabled is true, only in parent mode (behind the PIN on shared devices).
 * Renders nothing on iOS. The reward (+1 Courage per kid) is granted by the server via AdMob SSV.
 */
export function SupportAdButton() {
  const fid = useFid();
  const { adsEnabled } = useAppConfig();
  const parentMode = useParentModeActive();
  const { dayId, now } = useToday();
  const mode = useSession((s) => s.mode);
  const role = useSession((s) => s.role);
  const parentUnlockedUntil = useSession((s) => s.parentUnlockedUntil);
  const lastSupportAdDay = useSession((s) => s.lastSupportAdDay);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const visible =
    Platform.OS === 'android' &&
    parentMode &&
    canShowSupportAd(
      { os: Platform.OS, adsEnabled, access: { mode, role, parentUnlockedUntil }, lastSupportAdDay: null, today: dayId },
      now,
    );
  const watchedToday = lastSupportAdDay === dayId;

  useEffect(() => {
    if (visible) initAdsIfEnabled(adsEnabled).catch(() => undefined);
  }, [visible, adsEnabled]);

  if (Platform.OS !== 'android' || !visible || !fid) return null;

  const watch = async () => {
    setBusy(true);
    setMessage(null);
    const result = await showSupportAd(fid, adsEnabled);
    setBusy(false);
    if (result === 'earned') {
      useSession.getState().setLastSupportAdDay(dayId);
      setMessage('Thank you! Each hero gets +1 Courage soon.');
    } else if (result === 'unavailable') {
      setMessage('No video right now. Try again later.');
    }
  };

  return (
    <Card>
      <SectionTitle>Support Chore Legends</SectionTitle>
      <Body>Watch one short video (for grown-ups) to support the game. Each hero gets +1 Courage. Once a day.</Body>
      {message ? <Notice tone="ok">{message}</Notice> : null}
      <BigButton
        label={watchedToday ? 'Thanks! Come back tomorrow' : 'Watch a video'}
        icon="💛"
        tone="gold"
        busy={busy}
        disabled={busy || watchedToday}
        onPress={watch}
      />
    </Card>
  );
}
