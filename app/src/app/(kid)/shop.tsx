import {
  COMBINE_COUNT,
  GEAR_SLOTS,
  ITEM_TIERS,
  SHOP_PRICE,
  TIER_NAMES,
  gearName,
  isGearSlot,
  levelCap,
  type GearSlot,
  type ItemTier,
} from '@chore-legends/engine';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { GearIcon } from '@/components/GearIcon';
import { KidScreen } from '@/components/KidScreen';
import { Card, Chip, ChipRow, Notice, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { kidFriendlyError } from '@/lib/errors';
import { SLOT_LABEL, TIER_COLOR } from '@/lib/heroArt';
import type { Hero, Member } from '@/lib/models';
import { readAloud } from '@/lib/speech';
import { gearBonusLabel } from '@/lib/stats';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/** Gold a tier is "worth": Common is bought, each tier above takes 3 of the one below (Brad, Dec 21). */
function tierWorth(tier: ItemTier): number {
  return SHOP_PRICE * COMBINE_COUNT ** (tier - 1);
}

function ShopPage({ kid, hero, initialSlot }: { kid: Member; hero: Hero | null; initialSlot: GearSlot }) {
  const [slot, setSlot] = useState<GearSlot>(initialSlot);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  if (!hero) return <Notice>Your hero is getting ready...</Notice>;
  const worn = hero.gear[slot];

  const buy = async () => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await api.gearAction({ memberId: kid.id, action: 'buy', slot });
      const said = `You bought a ${gearName(slot, 1)}! Find it in your ${SLOT_LABEL[slot]} spares.`;
      setInfo(said);
      readAloud(said);
    } catch (e: unknown) {
      recordError(e, 'kid.shop.buy');
      setError(kidFriendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <View style={styles.titleRow}>
        <BigButton label="Back" icon="⬅️" tone="royal" onPress={() => router.back()} />
        <Text style={styles.wallet}>
          🪙 {hero.gold}   💠 {hero.shards}
        </Text>
      </View>
      <Title kid>Gear Shop</Title>
      <Text style={styles.intro}>
        Buy Common gear with gold. Better gear is earned: combine {COMBINE_COUNT} of the same kind, open treasure chests and win battles.
      </Text>
      <ChipRow>
        {GEAR_SLOTS.map((s) => (
          <Chip key={s} label={SLOT_LABEL[s]} selected={slot === s} onPress={() => { setSlot(s); setInfo(null); setError(null); }} />
        ))}
      </ChipRow>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {info ? <Notice tone="ok">{info}</Notice> : null}

      {ITEM_TIERS.map((t) => {
        const owned = hero.bag[slot][t - 1] ?? 0;
        const wearing = worn.tier === t;
        const top = gearBonusLabel(slot, { tier: t, level: levelCap(t) });
        return (
          <Card key={t} style={[styles.item, { borderColor: TIER_COLOR[t] }]}>
            <View style={styles.head}>
              <GearIcon slot={slot} tier={t} size={80} />
              <View style={styles.text}>
                <Text style={styles.name}>{gearName(slot, t)}</Text>
                <Text style={[styles.tier, { color: TIER_COLOR[t] }]}>{TIER_NAMES[t]}</Text>
                <Text style={styles.bonus}>
                  Up to level {levelCap(t)}: {top}
                </Text>
                {wearing || owned > 0 ? (
                  <Text style={styles.have}>
                    {wearing ? 'Wearing it' : ''}
                    {wearing && owned > 0 ? ' · ' : ''}
                    {owned > 0 ? `${owned} spare` : ''}
                  </Text>
                ) : null}
              </View>
            </View>
            {t === 1 ? (
              hero.gold >= SHOP_PRICE ? (
                <BigButton
                  label={`Buy: ${SHOP_PRICE} 🪙`}
                  tone="gold"
                  busy={busy}
                  disabled={busy}
                  accessibilityLabel={`Buy a ${gearName(slot, 1)} for ${SHOP_PRICE} gold`}
                  onPress={buy}
                />
              ) : (
                <Text style={styles.price}>
                  {SHOP_PRICE} 🪙 · You need {SHOP_PRICE - hero.gold} more.
                </Text>
              )
            ) : (
              <Text style={styles.how}>
                Worth {tierWorth(t).toLocaleString('en-US')} 🪙 · Combine {COMBINE_COUNT} {TIER_NAMES[(t - 1) as ItemTier]} or find it in chests and battles.
              </Text>
            )}
          </Card>
        );
      })}
      <BigButton
        label={`My ${SLOT_LABEL[slot]}`}
        icon="🛡️"
        tone="royal"
        accessibilityHint="Equip, combine and level up this gear"
        onPress={() => router.push({ pathname: '/gear', params: { slot } })}
      />
    </>
  );
}

/** Gear Shop (Brad, Dec 21): every slot and tier with its price or how to earn it. Common is for sale. */
export default function ShopScreen() {
  const params = useLocalSearchParams<{ slot?: string }>();
  const slot: GearSlot = isGearSlot(params.slot) ? params.slot : 'helmet';
  return <KidScreen>{(kid, hero) => <ShopPage kid={kid} hero={hero} initialSlot={slot} />}</KidScreen>;
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wallet: { fontSize: font.large, fontFamily: fonts.black, color: colors.goldDark },
  intro: { fontSize: font.body, fontFamily: fonts.bold, color: colors.ink, textAlign: 'center' },
  item: { gap: space.sm, borderWidth: 3, borderRadius: radius.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  text: { flex: 1, gap: 2 },
  name: { fontSize: font.large, fontFamily: fonts.black, color: colors.ink },
  tier: { fontSize: font.body, fontFamily: fonts.black },
  bonus: { fontSize: font.small, fontFamily: fonts.heavy, color: colors.leafDark },
  have: { fontSize: font.small, fontFamily: fonts.heavy, color: colors.royalDark },
  price: { fontSize: font.body, fontFamily: fonts.bold, color: colors.inkSoft, textAlign: 'center' },
  how: { fontSize: font.small, fontFamily: fonts.bold, color: colors.inkSoft, textAlign: 'center' },
});
