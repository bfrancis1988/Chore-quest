import { PET_STAGE_NAMES, PET_STAGE_THRESHOLDS, companionDamage, petEmoji, petStage, type PetStage } from '@chore-legends/engine';
import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { KidScreen } from '@/components/KidScreen';
import { ProgressBar } from '@/components/ProgressBar';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Card, Title } from '@/components/ui';
import type { Hero } from '@/lib/models';
import { colors, font, fonts, space } from '@/theme/theme';

function nextStage(stage: PetStage): PetStage | null {
  return stage === 0 ? 1 : stage === 1 ? 2 : stage === 2 ? 3 : null;
}

function PetPage({ hero }: { hero: Hero | null }) {
  const bob = useSharedValue(0);
  useEffect(() => {
    bob.value = withRepeat(withSequence(withTiming(-8, { duration: 700 }), withTiming(0, { duration: 700 })), -1);
  }, [bob]);
  const bobStyle = useAnimatedStyle(() => ({ transform: [{ translateY: bob.value }] }));

  const chores = hero?.lifetimeChores ?? 0;
  // The engine decides the stage from lifetime approved chores. Pets never get hungry or sad.
  const stage = petStage(chores);
  const next = nextStage(stage);
  const name = PET_STAGE_NAMES[stage];
  const say = next
    ? `Your pet is a ${name}. ${PET_STAGE_THRESHOLDS[next] - chores} more quests until it grows!`
    : `Your pet is a ${name}! It is fully grown and helps you in battle.`;

  return (
    <Card style={styles.center}>
      <Title kid>My Pet</Title>
      <Animated.Text style={[styles.pet, bobStyle]} accessibilityLabel={name}>
        {petEmoji(stage)}
      </Animated.Text>
      <Text style={styles.name}>{name}</Text>
      <ReadAloudButton text={say} accessibilityLabel="Read about my pet out loud" />
      {next ? (
        <ProgressBar
          value={chores - PET_STAGE_THRESHOLDS[stage]}
          max={PET_STAGE_THRESHOLDS[next] - PET_STAGE_THRESHOLDS[stage]}
          caption={`${PET_STAGE_THRESHOLDS[next] - chores} more quests to grow`}
          color={colors.leaf}
          height={26}
          accessibilityLabel="Pet growth"
        />
      ) : (
        <Text style={styles.note}>Fully grown! 🌟</Text>
      )}
      <Text style={styles.note}>
        {stage >= 1
          ? `In battle, tap Companion for a ${companionDamage(stage)}-power helper move!`
          : 'Finish quests to hatch your egg!'}
      </Text>
      <Text style={styles.small}>Your pet never gets hungry or sad. It just grows when you do quests.</Text>
    </Card>
  );
}

/** Pet: grows with lifetime approved chores (engine petStage). */
export default function Pet() {
  return <KidScreen>{(_kid, hero) => <PetPage hero={hero} />}</KidScreen>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'stretch', gap: space.md },
  pet: { fontFamily: fonts.body, fontSize: 120, textAlign: 'center' },
  name: { fontSize: font.hero, fontFamily: fonts.black, color: colors.royalDark, textAlign: 'center' },
  note: { fontSize: font.large, fontFamily: fonts.bold, color: colors.ink, textAlign: 'center' },
  small: { fontFamily: fonts.body, fontSize: font.body, color: colors.inkSoft, textAlign: 'center' },
});
