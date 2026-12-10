import {
  GEAR_PRICES,
  GEAR_SLOTS,
  checkGearPurchase,
  heroStats,
  levelForXp,
  type BuyableGearTier,
  type GearSlot,
} from '@chore-legends/engine';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { HeroAvatar } from '@/components/HeroAvatar';
import { IconCard } from '@/components/IconCard';
import { KidScreen } from '@/components/KidScreen';
import { ProgressBar } from '@/components/ProgressBar';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Card, Notice, Title } from '@/components/ui';
import { api } from '@/lib/api';
import { recordError } from '@/lib/crash';
import { kidFriendlyError } from '@/lib/errors';
import { CLASS_LABEL, GEAR_NAMES, SLOT_LABEL, gearIcon } from '@/lib/heroArt';
import type { Hero, Member } from '@/lib/models';
import { readAloud } from '@/lib/speech';
import { colors, font, space } from '@/theme/theme';

function nextTier(tier: number): BuyableGearTier | null {
  return tier === 0 ? 1 : tier === 1 ? 2 : tier === 2 ? 3 : null;
}

function HeroPage({ kid, hero }: { kid: Member; hero: Hero | null }) {
  const [busy, setBusy] = useState<GearSlot | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!hero) return <Notice>Your hero is getting ready...</Notice>;

  const lvl = levelForXp(hero.xp);
  const stats = heroStats(hero.level, kid.heroClass, hero.gear);

  const buy = async (slot: GearSlot, tier: BuyableGearTier) => {
    setBusy(slot);
    setError(null);
    try {
      await api.buyGear({ memberId: kid.id, slot, tier });
      readAloud(`You got the ${GEAR_NAMES[slot][tier]}!`);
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
        <HeroAvatar
          heroClass={kid.heroClass}
          gender={kid.gender}
          level={hero.level}
          gear={hero.gear}
          size={160}
          accessibilityLabel={`${kid.nickname} the ${CLASS_LABEL[kid.heroClass]}`}
        />
        <Title kid>
          {kid.nickname} the {CLASS_LABEL[kid.heroClass]}
        </Title>
        <Text style={styles.level}>Level {hero.level}</Text>
        <View style={{ alignSelf: 'stretch' }}>
          <ProgressBar
            value={lvl.intoLevel}
            max={lvl.toNext}
            caption={`${lvl.intoLevel} / ${lvl.toNext} XP to level ${hero.level + 1}`}
            color={colors.royal}
            height={26}
            accessibilityLabel="Experience to the next level"
          />
        </View>
        <Text style={styles.stats} accessibilityLabel={`Health ${stats.maxHp}, attack ${stats.attack}, defense ${stats.defense}`}>
          ❤️ {stats.maxHp}   ⚔️ {stats.attack}   🛡️ {stats.defense}   ✨ {stats.skill}
        </Text>
        <ReadAloudButton
          text={`${kid.nickname} the ${CLASS_LABEL[kid.heroClass]}. Level ${hero.level}. You have ${hero.gold} gold.`}
          accessibilityLabel="Read my hero out loud"
        />
      </Card>

      <Title kid>Gear Shop</Title>
      <Text style={styles.note}>Gear costs Gold you earn on quests and adventures.</Text>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {GEAR_SLOTS.map((slot) => {
        const tier = hero.gear[slot];
        const next = nextTier(tier);
        const check = next ? checkGearPurchase(hero.gear, slot, next, hero.gold) : null;
        return (
          <IconCard
            key={slot}
            icon={gearIcon(slot, tier)}
            title={`${SLOT_LABEL[slot]}: ${GEAR_NAMES[slot][tier]}`}
            subtitle={next ? `Next: ${gearIcon(slot, next)} ${GEAR_NAMES[slot][next]}` : 'Best gear! 🏆'}
            accessibilityLabel={`${SLOT_LABEL[slot]}: ${GEAR_NAMES[slot][tier]}`}
          >
            {next ? (
              check?.ok ? (
                <BigButton
                  label={`Get it: ${GEAR_PRICES[next]} 🪙`}
                  accessibilityLabel={`Get ${GEAR_NAMES[slot][next]} for ${GEAR_PRICES[next]} gold`}
                  tone="gold"
                  size="kid"
                  busy={busy === slot}
                  disabled={busy !== null}
                  onPress={() => buy(slot, next)}
                />
              ) : (
                <Text style={styles.note}>
                  {GEAR_PRICES[next] - hero.gold > 0 ? `${GEAR_PRICES[next] - hero.gold} more 🪙 to go!` : ''}
                </Text>
              )
            ) : null}
          </IconCard>
        );
      })}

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

/** Hero: level bar, gear slots, Gold-only gear shop, titles. */
export default function HeroScreen() {
  return <KidScreen>{(kid, hero) => <HeroPage kid={kid} hero={hero} />}</KidScreen>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: space.md },
  level: { fontSize: font.title, fontWeight: '900', color: colors.royal },
  stats: { fontSize: font.large, fontWeight: '800', color: colors.ink },
  note: { fontSize: font.body, fontWeight: '700', color: colors.inkSoft, textAlign: 'center' },
  title: { fontSize: font.large, fontWeight: '800', color: colors.ink },
});
