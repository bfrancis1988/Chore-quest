import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PACKAGE_TYPE, type PurchasesOffering, type PurchasesPackage } from 'react-native-purchases';

import { BigButton } from '@/components/BigButton';
import { Scene } from '@/components/Scene';
import { Body, Card, Notice, TextLink, Title } from '@/components/ui';
import { recordError } from '@/lib/crash';
import { friendlyError } from '@/lib/errors';
import { useFid, useParentModeActive, usePremium } from '@/lib/hooks';
import { buyPackage, getDefaultOffering, isPurchasesAvailable, restorePurchases } from '@/lib/purchases';
import { colors, font, fonts, radius, space, touch } from '@/theme/theme';

const PERKS = [
  '🗺️ Seas 2 to 5 of the island adventure',
  '🐉 Weekly Family Raid boss',
  '🎁 Unlimited rewards',
  '📺 Screen-time and allowance tracking',
  '👪 Co-parents',
];

function label(pkg: PurchasesPackage): { title: string; note: string } {
  switch (pkg.packageType) {
    case PACKAGE_TYPE.MONTHLY:
      return { title: 'Monthly', note: `${pkg.product.priceString} / month` };
    case PACKAGE_TYPE.ANNUAL:
      return {
        title: 'Yearly',
        note: `${pkg.product.priceString} / year${pkg.product.introPrice ? ' · 14-day free trial' : ''}`,
      };
    case PACKAGE_TYPE.LIFETIME:
      return { title: 'Lifetime', note: `${pkg.product.priceString} once` };
    default:
      return { title: pkg.product.title, note: pkg.product.priceString };
  }
}

/**
 * Family Pass paywall. Parent mode only (the parent layout redirects anything else), so kids
 * never see prices. "Continue free" is as large and visible as the trial button.
 */
export default function Paywall() {
  const fid = useFid();
  const parentMode = useParentModeActive();
  const premium = usePremium();
  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!fid || !parentMode) return;
    getDefaultOffering(fid)
      .then((o) => {
        setOffering(o);
        setSelected(o?.annual?.identifier ?? o?.availablePackages[0]?.identifier ?? null);
      })
      .catch((e: unknown) => {
        recordError(e, 'paywall.offerings');
        setError(friendlyError(e));
      })
      .finally(() => setLoading(false));
  }, [fid, parentMode]);

  const packages = useMemo(() => {
    if (!offering) return [];
    const ordered = [offering.monthly, offering.annual, offering.lifetime].filter(
      (p): p is PurchasesPackage => p !== null,
    );
    return ordered.length > 0 ? ordered : offering.availablePackages;
  }, [offering]);

  const pkg = packages.find((p) => p.identifier === selected) ?? null;
  const ctaLabel =
    pkg?.packageType === PACKAGE_TYPE.ANNUAL && pkg.product.introPrice ? 'Start 14-day free trial' : 'Get Family Pass';

  const buy = async () => {
    if (!fid || !pkg) return;
    setBusy('buy');
    setError(null);
    try {
      const outcome = await buyPackage(fid, pkg);
      if (outcome === 'purchased') {
        setInfo('Thank you! Family Pass is turning on. It can take a minute.');
      }
    } catch (e: unknown) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  if (!parentMode) return null;

  return (
    <Scene>
      <Title>Family Pass 👑</Title>
      <Card>
        {PERKS.map((p) => (
          <Body key={p}>{p}</Body>
        ))}
        <Body>The free plan keeps Sea 1, up to 5 rewards and unlimited kids, forever.</Body>
      </Card>
      {premium ? <Notice tone="ok">Your family already has the Pass. Thank you!</Notice> : null}
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {info ? <Notice tone="ok">{info}</Notice> : null}
      {!isPurchasesAvailable() ? <Notice>The store is not set up in this build.</Notice> : null}
      {loading && isPurchasesAvailable() ? <Body>Loading plans...</Body> : null}

      <View style={{ gap: space.md }}>
        {packages.map((p) => {
          const l = label(p);
          const on = p.identifier === selected;
          return (
            <Pressable
              key={p.identifier}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${l.title}, ${l.note}`}
              onPress={() => setSelected(p.identifier)}
              style={[styles.plan, on && styles.planOn]}
            >
              <Text style={styles.planTitle}>
                {l.title}
                {p.packageType === PACKAGE_TYPE.ANNUAL ? '  · best value' : ''}
              </Text>
              <Text style={styles.planNote}>{l.note}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* Same size and weight: "Continue free" is as visible as the purchase button. */}
      <BigButton
        label={ctaLabel}
        tone="gold"
        busy={busy === 'buy'}
        disabled={busy !== null || !pkg || premium}
        onPress={buy}
      />
      <BigButton label="Continue free" tone="royal" disabled={busy !== null} onPress={() => router.back()} />

      {fid && isPurchasesAvailable() ? (
        <TextLink
          label="Restore purchases"
          onPress={() => {
            setBusy('restore');
            restorePurchases(fid)
              .then((ok) => setInfo(ok ? 'Family Pass restored.' : 'No Family Pass found for this store account.'))
              .catch((e: unknown) => setError(friendlyError(e)))
              .finally(() => setBusy(null));
          }}
        />
      ) : null}
      <Body>
        Subscriptions renew automatically until cancelled in your store account. The trial converts to the yearly
        plan unless cancelled at least 24 hours before it ends.
      </Body>
    </Scene>
  );
}

const styles = StyleSheet.create({
  plan: {
    minHeight: touch.parent + 16,
    borderRadius: radius.lg,
    borderWidth: 3,
    borderColor: colors.parchmentEdge,
    backgroundColor: colors.white,
    padding: space.md,
    justifyContent: 'center',
  },
  planOn: { borderColor: colors.royal, backgroundColor: colors.royalLight },
  planTitle: { fontSize: font.large, fontFamily: fonts.heavy, color: colors.ink },
  planNote: { fontFamily: fonts.body, fontSize: font.body, color: colors.inkSoft },
});
