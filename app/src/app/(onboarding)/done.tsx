import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { Scene } from '@/components/Scene';
import { Body, Card, Title } from '@/components/ui';
import { useSession } from '@/lib/session';
import { font, fonts, space } from '@/theme/theme';

/** Step 4: done. Explain the 1-minute daily loop and how kids play. */
export default function Done() {
  return (
    <Scene variant="kid" contentStyle={{ paddingTop: space.xxl * 2 }}>
      <Text style={styles.big} accessibilityLabel="Celebration">
        🎉🏰🎉
      </Text>
      <Title kid>Your kingdom is ready!</Title>
      <Card>
        <Body>Every day: kids tap "I did it!" on their quests. You approve them on the Today tab (one tap: Approve all).</Body>
        <Body>Kids can play on this phone (Kid mode) or on their own device: Family, then Pair a device.</Body>
      </Card>
      <BigButton label="Go to Today" icon="✅" tone="royal" onPress={() => router.replace('/today')} />
      <BigButton
        label="Hand to kids now"
        icon="🧒"
        tone="gold"
        onPress={() => {
          useSession.getState().enterKidMode();
          router.replace('/pick-hero');
        }}
      />
    </Scene>
  );
}

const styles = StyleSheet.create({
  big: { fontFamily: fonts.body, fontSize: font.giant, textAlign: 'center' },
});
