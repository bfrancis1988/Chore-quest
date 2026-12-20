import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { ReadAloudButton } from '@/components/ReadAloudButton';
import { Scene } from '@/components/Scene';
import { Body, Title } from '@/components/ui';
import { colors, font, fonts, space } from '@/theme/theme';

export default function Welcome() {
  return (
    <Scene variant="kid" contentStyle={styles.content}>
      <View style={styles.crest} accessible accessibilityLabel="Chore Legends gold shield">
        <Text style={styles.crestIcon}>🛡️</Text>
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
  crest: { alignSelf: 'center' },
  crestIcon: { fontFamily: fonts.body, fontSize: font.giant * 1.6 },
  tagline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.parchment,
    borderRadius: 20,
    padding: space.md,
  },
});
