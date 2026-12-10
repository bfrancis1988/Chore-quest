import { COURAGE_CAP } from '@chore-legends/engine';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { HeroAvatar } from '@/components/HeroAvatar';
import { LockButton } from '@/components/ui';
import type { Hero, Member } from '@/lib/models';
import { colors, font, radius, shadow, space } from '@/theme/theme';

/** Kid top bar: hero face (tap to switch hero), wallet, and the parent lock. */
export function KidHeader({ kid, hero }: { kid: Member; hero: Hero | null }) {
  return (
    <View style={[styles.bar, shadow]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${kid.nickname}. Tap to switch hero`}
        onPress={() => router.push('/pick-hero')}
        style={styles.who}
      >
        <HeroAvatar heroClass={kid.heroClass} gender={kid.gender} level={hero?.level ?? 1} size={48} accessibilityLabel={`${kid.nickname}'s hero`} />
        <Text style={styles.name} numberOfLines={1}>
          {kid.nickname}
        </Text>
      </Pressable>
      <View style={styles.wallet} accessible accessibilityLabel={`${hero?.gold ?? 0} gold, ${hero?.stars ?? 0} stars, ${hero?.courage ?? 0} courage`}>
        <Text style={styles.coin}>🪙 {hero?.gold ?? 0}</Text>
        <Text style={styles.coin}>⭐ {hero?.stars ?? 0}</Text>
        <Text style={styles.coin}>
          🔥 {hero?.courage ?? 0}/{COURAGE_CAP}
        </Text>
      </View>
      <LockButton />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.parchment,
    borderRadius: radius.xl,
    borderWidth: 3,
    borderColor: colors.gold,
    padding: space.sm,
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 },
  name: { fontSize: font.large, fontWeight: '900', color: colors.royalDark, flexShrink: 1 },
  wallet: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm, flexWrap: 'wrap' },
  coin: { fontSize: font.body, fontWeight: '800', color: colors.ink },
});
