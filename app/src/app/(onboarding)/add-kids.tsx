import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { AddKidForm } from '@/components/AddKidForm';
import { BigButton } from '@/components/BigButton';
import { HeroAvatar } from '@/components/HeroAvatar';
import { Scene } from '@/components/Scene';
import { Body, Card, Title } from '@/components/ui';
import { useKids } from '@/lib/hooks';
import { colors, font, fonts, space } from '@/theme/theme';

/** Step 2: add each kid (nickname, hero, age band). */
export default function AddKids() {
  const kids = useKids();
  return (
    <Scene contentStyle={{ paddingTop: space.xxl * 2 }}>
      <Title>Add your kids</Title>
      <Body>Add as many as you like. You can add more later under Family.</Body>
      {kids.data.length > 0 ? (
        <Card>
          {kids.data.map((k) => (
            <View key={k.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <HeroAvatar heroClass={k.heroClass} gender={k.gender} size={48} accessibilityLabel={`${k.nickname}'s hero`} />
              <Text style={{ fontSize: font.large, fontFamily: fonts.bold, color: colors.ink }}>
                {k.nickname} ({k.ageBand})
              </Text>
            </View>
          ))}
        </Card>
      ) : null}
      <AddKidForm />
      <BigButton
        label="Next: pick chores"
        icon="➡️"
        tone="royal"
        disabled={kids.data.length === 0}
        onPress={() => router.push('/starter-chores')}
      />
    </Scene>
  );
}
