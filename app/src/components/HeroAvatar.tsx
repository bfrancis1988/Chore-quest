import type { Gender, HeroClass } from '@chore-legends/engine';
import { Image, StyleSheet, Text, View } from 'react-native';

import { heroFace, heroImage } from '@/lib/heroArt';
import { colors, fonts } from '@/theme/theme';

export interface HeroAvatarProps {
  readonly heroClass: HeroClass;
  readonly gender: Gender;
  readonly level?: number;
  readonly size?: number;
  readonly accessibilityLabel?: string;
  /** A parent who plays: shows the grown-up art. */
  readonly grownUp?: boolean;
}

/**
 * Hero picture: the class portrait for the hero's level stage (assets/heroes, wired in heroArt.ts;
 * emoji face if a portrait is missing). Gear is never drawn on the hero: it lives on the stats page.
 */
export function HeroAvatar({ heroClass, gender, level = 1, size = 120, accessibilityLabel, grownUp = false }: HeroAvatarProps) {
  const image = heroImage(heroClass, gender, level, grownUp);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? `${heroClass} hero`}
      style={[
        styles.base,
        // Portraits are full-bleed square paintings, so they sit in a rounded square, not a circle.
        { width: size, height: size, borderRadius: image ? size * 0.22 : size / 2 },
      ]}
    >
      {image ? (
        <Image source={image} style={{ width: size, height: size }} resizeMode="cover" />
      ) : (
        <Text style={{ fontFamily: fonts.body, fontSize: size * 0.55 }}>{heroFace(heroClass, gender)}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.skyDeep,
    borderWidth: 4,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
