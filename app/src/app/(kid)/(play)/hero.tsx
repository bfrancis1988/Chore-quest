import {
  GEAR_PRICES,
  GEAR_SLOTS,
  PET_STAGE_NAMES,
  checkGearPurchase,
  gearIcon,
  gearName,
  levelForXp,
  petEmoji,
  type BuyableGearTier,
  type GearSlot,
} from '@chore-legends/engine';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { HeroAvatar } from '@/components/HeroAvatar';
import { KidScreen } from '@/components/KidScreen';
import { ProgressBar } from '@/components/ProgressBar';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Card, Notice, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { kidFriendlyError } from '@/lib/errors';
import { CLASS_LABEL, SLOT_LABEL } from '@/lib/heroArt';
import type { Hero, Member } from '@/lib/models';
import { readAloud } from '@/lib/speech';
import { classPower, gearBonusLabel, petLine, statRows, tierStars } from '@/lib/stats';
import { colors, font, radius, space } from '@/theme/theme';

function nextTier(tier: number): BuyableGearTier | null {
  return tier === 0 ? 1 : tier === 1 ? 2 : tier === 2 ? 3 : null;
}

function HeroPage({ kid, hero }: { kid: Member; hero: Hero | null }) {
  const [busy, setBusy] = useState<GearSlot | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!hero) return <Notice>Your hero is getting ready...</Notice>;

  const lvl = levelForXp(hero.xp);
  const rows = statRows(kid.heroClass, hero.level, hero.gear);
  const power = classPower(kid.heroClass, hero.level, hero.gear);
  const heroName = `${kid.nickname} the ${CLASS_LABEL[kid.heroClass]}`;

  const buy = async (slot: GearSlot, tier: BuyableGearTier) => {
    setBusy(slot);
    setError(null);
    try {
      await api.buyGear({ memberId: kid.id, slot, tier });
      readAloud(`You got the ${gearName(slot, tier)}!`);
    } catch (e: unknown) {
      recordError(e, 'kid.buyGear');
      setError(kidFriendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Card style={styles.center}>
        <HeroAvatar heroClass={kid.heroClass} gender={kid.gender} level={hero.level} size={200} accessibilityLabel={heroName} />
        <Title kid>{heroName}</Title>
        <Text style={styles.level}>Level {hero.level}</Text>
        <View style={styles.stretch}>
          <ProgressBar
            value={lvl.intoLevel}
            max={lvl.toNext}
            caption={`${lvl.intoLevel} / ${lvl.toNext} XP to level ${hero.level + 1}`}
            color={colors.royal}
            height={26}
            accessibilityLabel="Experience to the next level"
          />
        </View>
        <Text style={styles.gold} accessibilityLabel={`You have ${hero.gold} gold`}>
          🪙 {hero.gold} Gold
        </Text>
      </Card>

      <View style={styles.titleRow}>
        <Title kid>My Stats</Title>
        <ReadAloudButton
          text={`${heroName}. Level ${hero.level}. ${rows.map((r) => r.spoken).join('. ')}. ${power}`}
          accessibilityLabel="Read my stats out loud"
        />
      </View>
      <Card>
        <View style={styles.grid}>
          {rows.map((r) => (
            <View key={r.key} style={styles.statTile} accessible accessibilityLabel={r.fromGear > 0 ? `${r.spoken}, ${r.fromGear} from gear` : r.spoken}>
              <Text style={styles.statIcon}>{r.icon}</Text>
              <Text style={styles.statValue}>{r.value}</Text>
              <Text style={styles.statLabel}>{r.label}</Text>
              {r.fromGear > 0 ? <Text style={styles.fromGear}>+{r.fromGear} gear</Text> : null}
            </View>
          ))}
        </View>
        <Text style={styles.power}>{power}</Text>
      </Card>

      <Title kid>My Gear</Title>
      <Text style={styles.note}>Gear costs Gold you earn on quests and adventures.</Text>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      <View style={styles.grid}>
        {GEAR_SLOTS.map((slot) => {
          const tier = hero.gear[slot];
          const next = nextTier(tier);
          const check = next ? checkGearPurchase(hero.gear, slot, next, hero.gold) : null;
          const short = next ? GEAR_PRICES[next] - hero.gold : 0;
          return (
            <View
              key={slot}
              style={styles.gearTile}
              accessible={!check?.ok}
              accessibilityLabel={`${SLOT_LABEL[slot]}: ${gearName(slot, tier)}, ${gearBonusLabel(slot, tier)}`}
            >
              <Text style={styles.gearSlot}>{SLOT_LABEL[slot]}</Text>
              <Text style={styles.gearIcon}>{gearIcon(slot, tier)}</Text>
              <Text style={styles.gearName} numberOfLines={2}>
                {gearName(slot, tier)}
              </Text>
              <Text style={styles.stars} accessibilityLabel={`Level ${tier} of 3`}>
                {tierStars(tier)}
              </Text>
              <Text style={styles.bonus}>{gearBonusLabel(slot, tier)}</Text>
              {next && check?.ok ? (
                <Text style={styles.next}>
                  Next: {gearIcon(slot, next)} {gearName(slot, next)}
                </Text>
              ) : null}
              {next ? (
                check?.ok ? (
                  <BigButton
                    label={`${GEAR_PRICES[next]} 🪙`}
                    accessibilityLabel={`Get ${gearName(slot, next)} for ${GEAR_PRICES[next]} gold`}
                    tone="gold"
                    busy={busy === slot}
                    disabled={busy !== null}
                    onPress={() => buy(slot, next)}
                  />
                ) : (
                  <Text style={styles.note}>
                    Next {gearIcon(slot, next)}: {short} more 🪙
                  </Text>
                )
              ) : (
                <Text style={styles.best}>Best gear! 🏆</Text>
              )}
            </View>
          );
        })}
      </View>

      <Title kid>My Pet</Title>
      <Card style={styles.petRow}>
        <Text style={styles.petEmoji}>{petEmoji(hero.petStage)}</Text>
        <View style={styles.petText}>
          <Text style={styles.petName}>{PET_STAGE_NAMES[hero.petStage]}</Text>
          <Text style={styles.note}>{petLine(hero.petStage)}</Text>
        </View>
      </Card>

      <Title kid>Titles</Title>
      <Card>
        {hero.titles.length === 0 ? (
          <Text style={styles.note}>Do the same chore every week for 4 weeks to earn a title!</Text>
        ) : (
          hero.titles.map((t) => (
            <Text key={t} style={styles.title}>
              🏅 {t}
            </Text>
          ))
        )}
      </Card>
    </>
  );
}

/** Hero stats page: portrait, level, stats (with what gear adds), class power, gear and shop, pet, titles. */
export default function HeroScreen() {
  return <KidScreen>{(kid, hero) => <HeroPage kid={kid} hero={hero} />}</KidScreen>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: space.md },
  stretch: { alignSelf: 'stretch' },
  level: { fontSize: font.title, fontWeight: '900', color: colors.royal },
  gold: { fontSize: font.large, fontWeight: '900', color: colors.goldDark },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md },
  statTile: {
    width: 96,
    alignItems: 'center',
    paddingVertical: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.parchmentDeep,
  },
  statIcon: { fontSize: 28 },
  statValue: { fontSize: font.title, fontWeight: '900', color: colors.ink },
  statLabel: { fontSize: font.small, fontWeight: '800', color: colors.inkSoft },
  fromGear: { fontSize: font.small, fontWeight: '800', color: colors.leafDark },
  power: { marginTop: space.md, fontSize: font.body, fontWeight: '800', color: colors.royalDark, textAlign: 'center' },
  gearTile: {
    width: 158,
    alignItems: 'center',
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 3,
    borderColor: colors.parchmentEdge,
    backgroundColor: colors.parchment,
  },
  gearSlot: { fontSize: font.small, fontWeight: '900', color: colors.inkSoft, textTransform: 'uppercase' },
  gearIcon: { fontSize: 44 },
  gearName: { fontSize: font.body, fontWeight: '900', color: colors.ink, textAlign: 'center' },
  stars: { fontSize: font.large, color: colors.goldDark, letterSpacing: 2 },
  bonus: { fontSize: font.small, fontWeight: '800', color: colors.leafDark },
  best: { fontSize: font.body, fontWeight: '900', color: colors.goldDark },
  next: { fontSize: font.small, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  note: { fontSize: font.body, fontWeight: '700', color: colors.inkSoft, textAlign: 'center' },
  petRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  petEmoji: { fontSize: 56 },
  petText: { flex: 1, gap: space.xs },
  petName: { fontSize: font.large, fontWeight: '900', color: colors.ink },
  title: { fontSize: font.large, fontWeight: '800', color: colors.ink },
});
