import { router } from 'expo-router';
import { Image, StyleSheet, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Scene } from '@/components/Scene';
import { Body, Title } from '@/components/ui';
import { ISLAND_IMAGES } from '@/lib/mapArt';
import { colors, radius, shadow, space } from '@/theme/theme';

export default function Welcome() {
  return (
    <Scene variant="kid" contentStyle={styles.content}>
      <View style={styles.crest}>
        <Image source={ISLAND_IMAGES['hearthhaven']} style={styles.island} resizeMode="cover" accessibilityLabel="Hearthhaven, the first island of the adventure" />
      </View>
      <Title kid>Chore Legends</Title>
      <View style={styles.tagline}>
        <Body>Do real chores. Power up your hero. Save the kingdom together.</Body>
        <ReadAloudButton
          text="Chore Legends. Do real chores. Power up your hero. Save the kingdom together."
          accessibilityLabel="Read the welcome out loud"
          size={48}
        />
      </View>
      <BigButton
        label="I'm a parent"
        icon="👑"
        tone="royal"
        accessibilityHint="Sign in and set up your family"
        onPress={() => router.push('/sign-in')}
      />
      <BigButton
        label="Join my family"
        icon="🏰"
        tone="gold"
        size="kid"
        accessibilityHint="Use the code from a parent's phone to set up this device for kids"
        onPress={() => router.push('/join')}
      />
    </Scene>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space.xxl * 2, gap: space.xl },
  crest: {
    alignSelf: 'center',
    width: '78%',
    aspectRatio: 0.85,
    borderRadius: radius.xl,
    borderWidth: 5,
    borderColor: colors.gold,
    overflow: 'hidden',
    backgroundColor: colors.royal,
    ...shadow,
  },
  island: { width: '100%', height: '100%' },
  tagline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.parchment,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: colors.parchmentEdge,
    padding: space.md,
  },
});
