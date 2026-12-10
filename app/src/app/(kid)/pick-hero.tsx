import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HeroAvatar } from '@/components/HeroAvatar';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Scene } from '@/components/Scene';
import { Body, LockButton, Title } from '@/components/ui';
import { useHeroes, useKids } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { colors, font, radius, shadow, space } from '@/theme/theme';

/** "Who's playing?" Tap your hero's face. */
export default function PickHero() {
  const kids = useKids();
  const heroes = useHeroes();

  useEffect(() => {
    // Arriving here always means kid mode (a device unlock ends, a parent hands over the phone).
    const s = useSession.getState();
    if (s.mode !== 'kid') s.enterKidMode();
  }, []);

  return (
    <Scene variant="kid">
      <View style={styles.top}>
        <ReadAloudButton text="Who is playing? Tap your hero's face." accessibilityLabel="Read out loud: who is playing?" />
        <LockButton />
      </View>
      <Title kid>Who's playing?</Title>
      <View style={styles.grid}>
        {kids.data.map((k) => {
          const level = heroes.data.find((h) => h.id === k.id)?.level ?? 1;
          const gear = heroes.data.find((h) => h.id === k.id)?.gear;
          return (
            <Pressable
              key={k.id}
              accessibilityRole="button"
              accessibilityLabel={`Play as ${k.nickname}`}
              onPress={() => {
                useSession.getState().selectKid(k.id);
                router.replace('/quests');
              }}
              style={({ pressed }) => [styles.card, shadow, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
            >
              <HeroAvatar heroClass={k.heroClass} gender={k.gender} level={level} gear={gear} size={110} accessibilityLabel={`${k.nickname}'s hero`} />
              <Text style={styles.name}>{k.nickname}</Text>
            </Pressable>
          );
        })}
      </View>
      {!kids.loading && kids.data.length === 0 ? (
        <Body>No heroes yet. Ask a grown-up to add you under Family.</Body>
      ) : null}
    </Scene>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.lg },
  card: {
    width: 160,
    alignItems: 'center',
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.parchment,
    borderWidth: 4,
    borderColor: colors.gold,
  },
  name: { fontSize: font.title, fontWeight: '900', color: colors.royalDark },
});
