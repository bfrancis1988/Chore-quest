import { useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { Body, Card, Notice, SectionTitle } from '@/components/ui';
import { api, pairingExpiry } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { friendlyError } from '@/lib/errors';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/**
 * Invite a grown-up (Brad, Dec 21): a one-time code, good for a day, that makes another grown-up a
 * parent in this family with their own login. They get the same parent tools and can make their own hero.
 */
export function InviteGrownUpCard() {
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = code !== null && expiresAt !== null && Date.now() < expiresAt;

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const out = await api.createGrownUpInvite({});
      setCode(out.code.toUpperCase());
      setExpiresAt(pairingExpiry(out, Date.now()));
    } catch (e: unknown) {
      recordError(e, 'family.createGrownUpInvite');
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const share = () => {
    if (!code) return;
    Share.share({
      message: `Join our family on Chore Legends! Install the app, tap "I'm a parent", sign in with your own account, then tap "I have an invite code" and type ${code}. The code works for 24 hours.`,
    }).catch(() => undefined);
  };

  return (
    <Card>
      <SectionTitle>Invite a grown-up</SectionTitle>
      <Body>
        Add another parent or grandparent with their own login. They get the same parent tools (approve quests, chores, rewards) and
        can make their own hero. The family PIN stays the same.
      </Body>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {live ? (
        <View style={styles.center}>
          <Text style={styles.code} accessibilityLabel={`Invite code ${code.split('').join(' ')}`} selectable>
            {code}
          </Text>
          <Body style={styles.steps}>
            On their phone: install Chore Legends, tap "I'm a parent", sign in with their own Google, Apple or email account, then tap "I have an
            invite code". The code works once, for 24 hours.
          </Body>
          <BigButton label="Send the code" icon="✉️" tone="gold" onPress={share} />
        </View>
      ) : null}
      <BigButton label={live ? 'New code' : 'Make an invite code'} icon="👪" tone="royal" busy={busy} disabled={busy} onPress={create} />
    </Card>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: space.md },
  code: {
    fontSize: font.giant,
    fontFamily: fonts.black,
    letterSpacing: 8,
    color: colors.royalDark,
    backgroundColor: colors.parchment,
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    borderWidth: 3,
    borderColor: colors.gold,
  },
  steps: { textAlign: 'center' },
});
