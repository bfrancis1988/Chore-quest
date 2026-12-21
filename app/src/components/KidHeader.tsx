import { COURAGE_CAP } from '@chore-legends/engine';
import { router } from 'expo-router';
import { ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';

import { HeroAvatar } from '@/components/HeroAvatar';
import { LockButton } from '@/components/ui';
import { ISLAND_IMAGES } from '@/lib/mapArt';
import type { Hero, Member } from '@/lib/models';
import { colors, fonts, font, radius, shadow, space } from '@/theme/theme';

/** Painting behind the kid banner. Hearthhaven is every hero's home island. */
const BANNER_ART = ISLAND_IMAGES['hearthhaven'];

/**
 * Kid top bar, Storybook look: the island painting behind a royal wash, the hero's face in a gold
 * ring (tap to switch hero), name and level, wallet pills, and the parent lock.
 */
export function KidHeader({ kid, hero }: { kid: Member; hero: Hero | null }) {
  const level = hero?.level ?? 1;
  return (
    <ImageBackground
      source={BANNER_ART}
      resizeMode="cover"
      imageStyle={styles.art}
      style={[styles.banner, shadow]}
      accessibilityIgnoresInvertColors
    >
      <View style={styles.wash} pointerEvents="none" />
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${kid.nickname}, level ${level}. Tap to switch hero`}
          onPress={() => router.push('/pick-hero')}
          style={styles.who}
        >
          <View style={styles.ring}>
            <HeroAvatar heroClass={kid.heroClass} gender={kid.gender} grownUp={kid.role === 'parent'} level={level} size={60} accessibilityLabel={`${kid.nickname}'s hero`} />
          </View>
          <View style={styles.nameCol}>
            <Text style={styles.name} numberOfLines={1}>
              {kid.nickname}
            </Text>
            <View style={styles.levelPill}>
              <Text style={styles.levelText}>Level {level}</Text>
            </View>
          </View>
        </Pressable>
        <LockButton />
      </View>
      <View style={styles.wallet} accessible accessibilityLabel={`${hero?.gold ?? 0} gold, ${hero?.stars ?? 0} stars, ${hero?.courage ?? 0} courage`}>
        <View style={[styles.pill, styles.goldPill]}>
          <Text style={styles.pillText}>🪙 {hero?.gold ?? 0}</Text>
        </View>
        <View style={styles.pill}>
          <Text style={styles.pillText}>⭐ {hero?.stars ?? 0}</Text>
        </View>
        <View style={styles.pill}>
          <Text style={styles.pillText}>
            🔥 {hero?.courage ?? 0}/{COURAGE_CAP}
          </Text>
        </View>
      </View>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: radius.xl,
    borderWidth: 3,
    borderColor: colors.gold,
    padding: space.md,
    gap: space.sm,
    overflow: 'hidden',
    backgroundColor: colors.royal,
  },
  art: { borderRadius: radius.xl - 3, opacity: 0.95 },
  wash: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(26, 49, 120, 0.42)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md, flex: 1 },
  ring: {
    borderRadius: 40,
    borderWidth: 4,
    borderColor: colors.gold,
    backgroundColor: colors.parchment,
    overflow: 'hidden',
  },
  nameCol: { flexShrink: 1, gap: space.xs },
  name: {
    fontFamily: fonts.display,
    fontSize: font.title,
    color: colors.white,
    textShadowColor: colors.royalDark,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
  levelPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.parchment,
    borderWidth: 2,
    borderColor: colors.parchmentEdge,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
  },
  levelText: { fontFamily: fonts.heavy, fontSize: font.small, color: colors.ink },
  wallet: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  pill: {
    backgroundColor: colors.parchment,
    borderWidth: 2,
    borderColor: colors.parchmentEdge,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: 2,
  },
  goldPill: { backgroundColor: colors.gold, borderColor: colors.goldDark },
  pillText: { fontFamily: fonts.heavy, fontSize: font.body, color: colors.ink },
});
