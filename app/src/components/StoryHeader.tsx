import { ImageBackground, StyleSheet, Text, View } from 'react-native';

import { ISLAND_IMAGES } from '@/lib/mapArt';
import { colors, font, fonts, radius, space } from '@/theme/theme';

const ART = ISLAND_IMAGES['hearthhaven'];

/**
 * Storybook page header for setup screens: the Hearthhaven painting under a royal wash, a gold
 * edge, and the title in Fredoka. Sits at the top of a Scene and bleeds past its padding.
 */
export function StoryHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <ImageBackground source={ART} resizeMode="cover" style={styles.band} imageStyle={styles.art} accessibilityIgnoresInvertColors>
      <View style={styles.wash} pointerEvents="none" />
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  band: {
    marginHorizontal: -space.lg,
    marginTop: -space.lg,
    paddingHorizontal: space.lg,
    paddingTop: space.xxl * 2,
    paddingBottom: space.xl,
    gap: space.sm,
    borderBottomWidth: 5,
    borderBottomColor: colors.gold,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: colors.royal,
  },
  art: { opacity: 0.95 },
  wash: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(26, 49, 120, 0.55)' },
  title: {
    fontFamily: fonts.display,
    fontSize: font.hero,
    color: colors.white,
    textShadowColor: colors.royalDark,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
  subtitle: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 24, color: colors.white },
});
