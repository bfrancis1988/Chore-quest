import { gearIcon, type GearSlot, type GearTier } from '@chore-legends/engine';
import { Image, StyleSheet, Text } from 'react-native';

import { GEAR_IMAGES } from '@/lib/gearArt';
import { fonts } from '@/theme/theme';

/** A gear item's card art; starter gear (tier 0) has no card and shows its emoji instead. */
export function GearIcon({ slot, tier, size }: { slot: GearSlot; tier: GearTier; size: number }) {
  if (tier === 0) return <Text style={{ fontFamily: fonts.body, fontSize: Math.round(size * 0.6), lineHeight: size, textAlign: 'center', width: size }}>{gearIcon(slot, 0)}</Text>;
  return (
    <Image
      source={GEAR_IMAGES[slot][tier]}
      style={[styles.card, { width: size, height: size, borderRadius: Math.round(size * 0.08) }]}
      accessibilityIgnoresInvertColors
      resizeMode="cover"
    />
  );
}

const styles = StyleSheet.create({ card: { alignSelf: 'center' } });
