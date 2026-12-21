import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HeroAvatar } from '@/components/HeroAvatar';
import { PinCheckSheet } from '@/components/PinCheckSheet';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Scene } from '@/components/Scene';
import { Body, LockButton, Title } from '@/components/ui';
import { useHeroes, usePlayers } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { colors, font, fonts, radius, shadow, space } from '@/theme/theme';

/** "Who's playing?" Tap your hero's face. Kids pick freely; a grown-up's hero needs the PIN (Brad, Dec 21). */
export default function PickHero() {
  const kids = usePlayers();
  const heroes = useHeroes();
  const [grownUpId, setGrownUpId] = useState<string | null>(null);
  const grownUp = kids.data.find((k) => k.id === grownUpId) ?? null;

  const play = (id: string, isGrownUp: boolean) => {
    useSession.getState().selectKid(id, isGrownUp);
    router.replace('/quests');
  };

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
          return (
            <Pressable
              key={k.id}
              accessibilityRole="button"
              accessibilityLabel={`Play as ${k.nickname}`}
              onPress={() => (k.role === 'parent' ? setGrownUpId(k.id) : play(k.id, false))}
              style={({ pressed }) => [styles.card, shadow, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
            >
              <HeroAvatar heroClass={k.heroClass} gender={k.gender} grownUp={k.role === 'parent'} level={level} size={110} accessibilityLabel={`${k.nickname}'s hero`} />
              <Text style={styles.name}>{k.nickname}</Text>
            </Pressable>
          );
        })}
      </View>
      <PinCheckSheet
        visible={grownUp !== null}
        title={grownUp ? `${grownUp.nickname}'s hero` : 'Grown-up hero'}
        body="This is a grown-up's hero. Type the family PIN to play."
        onClose={() => setGrownUpId(null)}
        onVerified={() => {
          const id = grownUpId;
          setGrownUpId(null);
          if (id) play(id, true);
        }}
      />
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
  name: { fontSize: font.title, fontFamily: fonts.black, color: colors.royalDark },
});
