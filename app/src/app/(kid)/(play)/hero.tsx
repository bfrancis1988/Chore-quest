import { GEAR_SLOTS, PET_STAGE_NAMES, gearName, levelForXp, petEmoji } from '@chore-legends/engine';

import { BigButton } from '@/components/BigButton';
import { GearIcon } from '@/components/GearIcon';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { TrophyShelf } from '@/components/EventCards';
import { HeroAvatar } from '@/components/HeroAvatar';
import { KidScreen } from '@/components/KidScreen';
import { ProgressBar } from '@/components/ProgressBar';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Card, Notice, Title } from '@/components/ui';
import { CLASS_LABEL, SLOT_LABEL, TIER_COLOR } from '@/lib/heroArt';
import { useLoopStatus } from '@/lib/hooks';
import type { Hero, Member } from '@/lib/models';
import { classPower, gearBonusLabel, petLine, pieceLine, statRows } from '@/lib/stats';
import { colors, font, fonts, radius, space } from '@/theme/theme';

function HeroPage({ kid, hero }: { kid: Member; hero: Hero | null }) {
  const loops = useLoopStatus(kid.id);
  if (!hero) return <Notice>Your hero is getting ready...</Notice>;

  const lvl = levelForXp(hero.xp);
  const rows = statRows(kid.heroClass, hero.level, hero.gear);
  const power = classPower(kid.heroClass, hero.level, hero.gear);
  const heroName = `${kid.nickname} the ${CLASS_LABEL[kid.heroClass]}`;

  return (
    <>
      <Card style={styles.center}>
        <HeroAvatar heroClass={kid.heroClass} gender={kid.gender} grownUp={kid.role === 'parent'} level={hero.level} size={200} accessibilityLabel={heroName} />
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
        <Text style={styles.gold} accessibilityLabel={`You have ${hero.gold} gold and ${hero.shards} monster shards`}>
          🪙 {hero.gold} Gold   💠 {hero.shards} Shards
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
            <View key={r.key} style={styles.statTile} accessible accessibilityLabel={r.fromGear ? `${r.spoken}, ${r.fromGear} from gear` : r.spoken}>
              <Text style={styles.statIcon}>{r.icon}</Text>
              <Text style={styles.statValue}>{r.value}</Text>
              <Text style={styles.statLabel}>{r.label}</Text>
              {r.fromGear ? <Text style={styles.fromGear}>{r.fromGear} gear</Text> : null}
            </View>
          ))}
        </View>
        <Text style={styles.power}>{power}</Text>
      </Card>

      <Title kid>My Gear</Title>
      <Text style={styles.note}>Tap a slot to level it up, combine 3 spares into a better one, or shop.</Text>
      <BigButton label="Gear Shop" icon="🏪" tone="gold" accessibilityHint="See every piece of gear and what it costs" onPress={() => router.push('/shop')} />
      <View style={styles.grid}>
        {GEAR_SLOTS.map((slot) => {
          const piece = hero.gear[slot];
          const spares = hero.bag[slot].reduce((a, b) => a + b, 0);
          const canCombine = hero.bag[slot].some((n, i) => i < 4 && n >= 3);
          return (
            <Pressable
              key={slot}
              accessibilityRole="button"
              accessibilityLabel={`${SLOT_LABEL[slot]}: ${gearName(slot, piece.tier)}, ${pieceLine(piece)}, ${gearBonusLabel(slot, piece)}. ${spares} spare.`}
              onPress={() => router.push({ pathname: '/gear', params: { slot } })}
              style={({ pressed }) => [styles.gearTile, { borderColor: TIER_COLOR[piece.tier] }, pressed && styles.pressed]}
            >
              <Text style={styles.gearSlot}>{SLOT_LABEL[slot]}</Text>
              <GearIcon slot={slot} tier={piece.tier} size={88} />
              <Text style={styles.gearName} numberOfLines={2}>
                {gearName(slot, piece.tier)}
              </Text>
              <Text style={[styles.tier, { color: TIER_COLOR[piece.tier] }]}>{pieceLine(piece)}</Text>
              <Text style={styles.bonus}>{gearBonusLabel(slot, piece)}</Text>
              {spares > 0 ? <Text style={styles.spares}>{canCombine ? `🔨 ${spares} spare: combine!` : `${spares} spare`}</Text> : null}
            </Pressable>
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
      <TrophyShelf status={loops} />
    </>
  );
}

/** Hero stats page: portrait, level, stats (with what gear adds), class power, 6 gear slots (tap for the gear screen), pet, titles. */
export default function HeroScreen() {
  return <KidScreen>{(kid, hero) => <HeroPage kid={kid} hero={hero} />}</KidScreen>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: space.md },
  stretch: { alignSelf: 'stretch' },
  level: { fontSize: font.title, fontFamily: fonts.black, color: colors.royal },
  gold: { fontSize: font.large, fontFamily: fonts.black, color: colors.goldDark },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.md },
  statTile: {
    width: 96,
    alignItems: 'center',
    paddingVertical: space.sm,
    borderRadius: radius.md,
    backgroundColor: colors.parchmentDeep,
  },
  statIcon: { fontFamily: fonts.body, fontSize: 28 },
  statValue: { fontSize: font.title, fontFamily: fonts.black, color: colors.ink },
  statLabel: { fontSize: font.small, fontFamily: fonts.heavy, color: colors.inkSoft },
  fromGear: { fontSize: font.small, fontFamily: fonts.heavy, color: colors.leafDark },
  power: { marginTop: space.md, fontSize: font.body, fontFamily: fonts.heavy, color: colors.royalDark, textAlign: 'center' },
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
  gearSlot: { fontSize: font.small, fontFamily: fonts.black, color: colors.inkSoft, textTransform: 'uppercase' },
  gearName: { fontSize: font.body, fontFamily: fonts.black, color: colors.ink, textAlign: 'center' },
  tier: { fontSize: font.small, fontFamily: fonts.black },
  spares: { fontSize: font.small, fontFamily: fonts.black, color: colors.royalDark },
  pressed: { opacity: 0.8 },
  bonus: { fontSize: font.small, fontFamily: fonts.heavy, color: colors.leafDark },
  note: { fontSize: font.body, fontFamily: fonts.bold, color: colors.inkSoft, textAlign: 'center' },
  petRow: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  petEmoji: { fontFamily: fonts.body, fontSize: 56 },
  petText: { flex: 1, gap: space.xs },
  petName: { fontSize: font.large, fontFamily: fonts.black, color: colors.ink },
  title: { fontSize: font.large, fontFamily: fonts.heavy, color: colors.ink },
});
