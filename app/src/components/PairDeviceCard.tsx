import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { BigButton } from '@/components/BigButton';
import { Body, Card, Notice, SectionTitle } from '@/components/ui';
import { api, pairingExpiry } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { friendlyError } from '@/lib/errors';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/** Pair a kid device: large 6-character code plus a QR that opens chorelegends://join?code=... */
export function PairDeviceCard() {
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!expiresAt) return undefined;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [expiresAt]);

  const expired = expiresAt !== null && now >= expiresAt;
  const secondsLeft = expiresAt ? Math.max(0, Math.round((expiresAt - now) / 1000)) : 0;

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const out = await api.createPairingCode({});
      setCode(out.code.toUpperCase());
      setExpiresAt(pairingExpiry(out, Date.now()));
      setNow(Date.now());
    } catch (e: unknown) {
      recordError(e, 'family.createPairingCode');
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <SectionTitle>Pair a kid device</SectionTitle>
      <Body>On the kid's tablet or phone: install Chore Legends, tap "Join my family" and type this code.</Body>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {code && !expired ? (
        <View style={styles.center}>
          <Text style={styles.code} accessibilityLabel={`Pairing code ${code.split('').join(' ')}`} selectable>
            {code}
          </Text>
          <View style={styles.qr} accessible accessibilityLabel="QR code for the pairing code">
            <QRCode value={`chorelegends://join?code=${code}`} size={180} color={colors.ink} backgroundColor={colors.white} />
          </View>
          <Body>
            Expires in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
          </Body>
        </View>
      ) : null}
      <BigButton
        label={code && !expired ? 'New code' : 'Show pairing code'}
        icon="🔗"
        tone="royal"
        busy={busy}
        disabled={busy}
        onPress={create}
      />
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
  qr: { padding: space.md, backgroundColor: colors.white, borderRadius: radius.md },
});
