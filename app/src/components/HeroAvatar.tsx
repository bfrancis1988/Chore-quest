import { GEAR_SLOTS, STARTER_GEAR, gearIcon, type Gender, type HeroClass, type HeroGear } from '@chore-legends/engine';
import { Image, StyleSheet, Text, View } from 'react-native';

import { heroFace, heroImage } from '@/lib/heroArt';
import { colors } from '@/theme/theme';

export interface HeroAvatarProps {
  readonly heroClass: HeroClass;
  readonly gender: Gender;
  readonly level?: number;
  readonly gear?: HeroGear;
  readonly size?: number;
  readonly accessibilityLabel?: string;
}

/**
 * Hero picture: the class portrait for the hero's level stage (assets/heroes, wired in heroArt.ts;
 * emoji face if a portrait is missing) with gear badges on top. Starter gear (tier 0) is not drawn.
 */
export function HeroAvatar({
  heroClass,
  gender,
  level = 1,
  gear = STARTER_GEAR,
  size = 120,
  accessibilityLabel,
}: HeroAvatarProps) {
  const image = heroImage(heroClass, gender, level);
  const badge = Math.round(size * 0.3);
  const position: Record<(typeof GEAR_SLOTS)[number], object> = {
    helm: { top: -badge * 0.35, alignSelf: 'center' },
    weapon: { right: -badge * 0.25, top: size * 0.35 },
    armor: { left: -badge * 0.25, top: size * 0.35 },
    charm: { bottom: -badge * 0.2, right: size * 0.1 },
  };
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? `${heroClass} hero`}
      style={{ width: size, height: size }}
    >
      <View
        style={[
          styles.base,
          // Portraits are full-bleed square paintings, so they sit in a rounded square, not a circle.
          { width: size, height: size, borderRadius: image ? size * 0.22 : size / 2 },
        ]}
      >
        {image ? (
          <Image source={image} style={{ width: size, height: size }} resizeMode="cover" />
        ) : (
          <Text style={{ fontSize: size * 0.55 }}>{heroFace(heroClass, gender)}</Text>
        )}
      </View>
      {GEAR_SLOTS.map((slot) => {
        const tier = gear[slot];
        if (tier === 0) return null;
        return (
          <View
            key={slot}
            style={[
              styles.gear,
              { width: badge, height: badge, borderRadius: badge / 2, position: 'absolute' },
              position[slot],
            ]}
          >
            <Text style={{ fontSize: badge * 0.6 }}>{gearIcon(slot, tier)}</Text>
          </View>
        );
      })}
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
  gear: {
    backgroundColor: colors.parchment,
    borderWidth: 2,
    borderColor: colors.goldDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
