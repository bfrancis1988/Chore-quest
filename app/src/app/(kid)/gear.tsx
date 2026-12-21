import {
  COMBINE_COUNT,
  ITEM_TIERS,
  SALVAGE_SHARDS,
  SHOP_PRICE,
  TIER_NAMES,
  gearName,
  isGearSlot,
  levelCap,
  levelUpCost,
  type GearSlot,
  type ItemTier,
} from '@chore-legends/engine';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { KidScreen } from '@/components/KidScreen';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Card, Notice, Title } from '@/components/ui';
import { api, type GearActionInput } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { kidFriendlyError } from '@/lib/errors';
import { GearIcon } from '@/components/GearIcon';
import { SLOT_LABEL, TIER_COLOR } from '@/lib/heroArt';
import type { Hero, Member } from '@/lib/models';
import { readAloud } from '@/lib/speech';
import { gearBonusLabel, pieceLine } from '@/lib/stats';
import { colors, font, fonts, radius, space } from '@/theme/theme';

function GearPage({ kid, hero, slot }: { kid: Member; hero: Hero | null; slot: GearSlot }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmSalvage, setConfirmSalvage] = useState<ItemTier | null>(null);
  if (!hero) return <Notice>Your hero is getting ready...</Notice>;

  const piece = hero.gear[slot];
  const cap = levelCap(piece.tier);
  const cost = levelUpCost(piece.level);
  const spares = ITEM_TIERS.filter((t) => (hero.bag[slot][t - 1] ?? 0) > 0);

  const run = async (key: string, input: GearActionInput, said: string) => {
    setBusy(key);
    setError(null);
    setConfirmSalvage(null);
    try {
      await api.gearAction(input);
      readAloud(said);
    } catch (e: unknown) {
      recordError(e, `kid.gearAction.${input.action}`);
      setError(kidFriendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  let levelPart: ReactElement;
  if (piece.tier === 0) {
    levelPart = <Text style={styles.note}>Find or buy an item for this slot to start leveling it.</Text>;
  } else if (piece.level >= 10) {
    levelPart = <Text style={styles.best}>Top level! 🏆</Text>;
  } else if (piece.level >= cap) {
    levelPart = (
      <Text style={styles.note}>
        Level {cap} is the top for {TIER_NAMES[piece.tier]} gear. Combine spares into a better item to go higher!
      </Text>
    );
  } else {
    const short = [hero.gold < cost.gold ? `${cost.gold - hero.gold} more 🪙` : null, hero.shards < cost.shards ? `${cost.shards - hero.shards} more 💠` : null]
      .filter(Boolean)
      .join(' and ');
    levelPart =
      short.length === 0 ? (
        <BigButton
          label={`Level up: ${cost.gold} 🪙 + ${cost.shards} 💠`}
          accessibilityLabel={`Level up for ${cost.gold} gold and ${cost.shards} shards`}
          tone="gold"
          busy={busy === 'level'}
          disabled={busy !== null}
          onPress={() => run('level', { memberId: kid.id, action: 'levelUp', slot }, `Your ${SLOT_LABEL[slot]} is now level ${piece.level + 1}!`)}
        />
      ) : (
        <Text style={styles.note}>
          Next level costs {cost.gold} 🪙 and {cost.shards} 💠. You need {short}.
        </Text>
      );
  }

  return (
    <>
      <View style={styles.titleRow}>
        <BigButton label="Back" icon="⬅️" tone="royal" onPress={() => router.back()} />
        <ReadAloudButton
          text={`${SLOT_LABEL[slot]}: ${gearName(slot, piece.tier)}. ${pieceLine(piece)}. ${gearBonusLabel(slot, piece)}. You have ${hero.gold} gold and ${hero.shards} shards.`}
          accessibilityLabel="Read this gear out loud"
        />
      </View>
      <Title kid>{SLOT_LABEL[slot]}</Title>
      <Text style={styles.wallet}>
        🪙 {hero.gold}   💠 {hero.shards}
      </Text>
      {error ? <Notice tone="warn">{error}</Notice> : null}

      <Card style={[styles.center, { borderColor: TIER_COLOR[piece.tier], borderWidth: 3 }]}>
        <GearIcon slot={slot} tier={piece.tier} size={168} />
        <Text style={styles.name}>{gearName(slot, piece.tier)}</Text>
        <Text style={[styles.tier, { color: TIER_COLOR[piece.tier] }]}>{pieceLine(piece)}</Text>
        <Text style={styles.bonus}>{gearBonusLabel(slot, piece)}</Text>
        {levelPart}
      </Card>

      <Title kid>Spare items</Title>
      {spares.length === 0 ? (
        <Card>
          <Text style={styles.note}>No spares yet. Treasure chests, battles and the shop give items.</Text>
        </Card>
      ) : (
        spares.map((t) => {
          const count = hero.bag[slot][t - 1] ?? 0;
          const next = t < 5 ? ((t + 1) as ItemTier) : null;
          return (
            <Card key={t} style={[styles.spare, { borderColor: TIER_COLOR[t], borderWidth: 3 }]}>
              <View style={styles.spareHead}>
                <GearIcon slot={slot} tier={t} size={72} />
                <View style={styles.spareText}>
                  <Text style={styles.name}>{gearName(slot, t)}</Text>
                  <Text style={[styles.tier, { color: TIER_COLOR[t] }]}>
                    {TIER_NAMES[t]} × {count}
                  </Text>
                </View>
              </View>
              <View style={styles.actions}>
                {t !== piece.tier ? (
                  <BigButton
                    label="Equip"
                    icon="🧤"
                    tone="royal"
                    busy={busy === `equip${t}`}
                    disabled={busy !== null}
                    accessibilityLabel={`Equip ${gearName(slot, t)}`}
                    onPress={() => run(`equip${t}`, { memberId: kid.id, action: 'equip', slot, tier: t }, `You put on the ${gearName(slot, t)}!`)}
                  />
                ) : null}
                {next && count >= COMBINE_COUNT ? (
                  <BigButton
                    label={`Combine 3 → ${TIER_NAMES[next]}`}
                    icon="🔨"
                    tone="gold"
                    busy={busy === `combine${t}`}
                    disabled={busy !== null}
                    accessibilityLabel={`Combine 3 ${gearName(slot, t)} into a ${gearName(slot, next)}`}
                    onPress={() => run(`combine${t}`, { memberId: kid.id, action: 'combine', slot, tier: t }, `You made a ${gearName(slot, next)}!`)}
                  />
                ) : null}
                <BigButton
                  label={confirmSalvage === t ? `Tap again: break 1 for ${SALVAGE_SHARDS[t]} 💠` : `Break 1 → ${SALVAGE_SHARDS[t]} 💠`}
                  icon="💥"
                  tone={confirmSalvage === t ? 'gold' : 'royal'}
                  busy={busy === `salvage${t}`}
                  disabled={busy !== null}
                  accessibilityLabel={`Break one ${gearName(slot, t)} into ${SALVAGE_SHARDS[t]} shards`}
                  onPress={() =>
                    confirmSalvage === t
                      ? run(`salvage${t}`, { memberId: kid.id, action: 'salvage', slot, tier: t, count: 1 }, `You got ${SALVAGE_SHARDS[t]} shards!`)
                      : setConfirmSalvage(t)
                  }
                />
              </View>
            </Card>
          );
        })
      )}

      <Title kid>Shop</Title>
      <Card style={styles.center}>
        <GearIcon slot={slot} tier={1} size={96} />
        <Text style={styles.name}>{gearName(slot, 1)}</Text>
        <Text style={[styles.tier, { color: TIER_COLOR[1] }]}>Common</Text>
        {hero.gold >= SHOP_PRICE ? (
          <BigButton
            label={`Buy: ${SHOP_PRICE} 🪙`}
            tone="gold"
            busy={busy === 'buy'}
            disabled={busy !== null}
            accessibilityLabel={`Buy a ${gearName(slot, 1)} for ${SHOP_PRICE} gold`}
            onPress={() => run('buy', { memberId: kid.id, action: 'buy', slot }, `You bought a ${gearName(slot, 1)}!`)}
          />
        ) : (
          <Text style={styles.note}>
            Costs {SHOP_PRICE} 🪙. You need {SHOP_PRICE - hero.gold} more.
          </Text>
        )}
      </Card>
      <BigButton
        label="See all gear in the shop"
        icon="🏪"
        tone="royal"
        onPress={() => router.push({ pathname: '/shop', params: { slot } })}
      />
    </>
  );
}

/** Gear for one slot: equipped piece and level-up, spare items (equip, combine 3 into 1, break for shards), shop. */
export default function GearScreen() {
  const params = useLocalSearchParams<{ slot?: string }>();
  const slot = isGearSlot(params.slot) ? params.slot : null;
  if (!slot) {
    return (
      <KidScreen>
        {() => <BigButton label="Back" icon="⬅️" tone="royal" onPress={() => router.back()} />}
      </KidScreen>
    );
  }
  return <KidScreen>{(kid, hero) => <GearPage kid={kid} hero={hero} slot={slot} />}</KidScreen>;
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  wallet: { fontSize: font.large, fontFamily: fonts.black, color: colors.goldDark },
  center: { alignItems: 'center', gap: space.sm },
  name: { fontSize: font.large, fontFamily: fonts.black, color: colors.ink, textAlign: 'center' },
  tier: { fontSize: font.body, fontFamily: fonts.black },
  bonus: { fontSize: font.body, fontFamily: fonts.heavy, color: colors.leafDark },
  best: { fontSize: font.large, fontFamily: fonts.black, color: colors.goldDark },
  note: { fontSize: font.body, fontFamily: fonts.bold, color: colors.inkSoft, textAlign: 'center' },
  spare: { gap: space.md, borderRadius: radius.lg },
  spareHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  spareText: { flex: 1 },
  actions: { gap: space.sm },
});
