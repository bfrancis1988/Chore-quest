// One fighter on the battle stage: a cut-out sprite (or a framed portrait / emoji when there is no
// sprite) that breathes while waiting, lunges when it attacks, flashes and slides back when hit,
// zooms on a crit, and poofs away (or hops off) at the end. Ported from Emerald Crown's
// AttackBounce / HitFlash / DeathFade, driven by counters so each new number replays a move.

import { useEffect, type ReactNode } from 'react';
import { Image, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { BattleTiming } from '@/lib/battleFx';
import { colors, fonts } from '@/theme/theme';

export type FighterEnding = 'none' | 'defeated' | 'fled';

export interface FighterProps {
  /** 'hero' attacks up and to the right; 'monster' down and to the left. */
  readonly side: 'hero' | 'monster';
  readonly size: number;
  readonly sprite?: ImageSourcePropType;
  readonly portrait?: ImageSourcePropType;
  readonly emoji?: string;
  /** Rendered instead of a portrait when there is no sprite (the hero's framed avatar). */
  readonly fallback?: ReactNode;
  /** Bump to play a lunge. */
  readonly attackTick: number;
  /** Bump to play a hit. */
  readonly hitTick: number;
  /** The last hit was a crit: zoom on the hit. */
  readonly crit: boolean;
  readonly ending: FighterEnding;
  readonly timing: BattleTiming;
  readonly accessibilityLabel: string;
}

export function Fighter(props: FighterProps) {
  const { side, size, sprite, portrait, emoji, fallback, attackTick, hitTick, crit, ending, timing, accessibilityLabel } = props;
  const dir = side === 'hero' ? 1 : -1;
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const bob = useSharedValue(0);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const flash = useSharedValue(0);

  // Idle breathing, offset per side so the two don't bob in step.
  useEffect(() => {
    if (timing.idleBobPx === 0 || ending !== 'none') {
      cancelAnimation(bob);
      bob.value = withTiming(0, { duration: 150 });
      return;
    }
    bob.value = withDelay(
      side === 'hero' ? 0 : timing.idleMs / 2,
      withRepeat(
        withSequence(
          withTiming(-timing.idleBobPx, { duration: timing.idleMs / 2, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: timing.idleMs / 2, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(bob);
  }, [bob, ending, side, timing.idleBobPx, timing.idleMs]);

  // Lunge toward the other fighter and spring back.
  useEffect(() => {
    if (attackTick === 0) return;
    const out = { duration: timing.lungeMs * 0.55, easing: Easing.out(Easing.quad) };
    const back = { duration: timing.lungeMs, easing: Easing.inOut(Easing.quad) };
    x.value = withSequence(withTiming(dir * timing.lungePx, out), withTiming(0, back));
    y.value = withSequence(withTiming(-dir * timing.lungePx * 0.45, out), withTiming(0, back));
    scale.value = withSequence(withTiming(1.06, out), withTiming(1, back));
  }, [attackTick, dir, scale, timing.lungeMs, timing.lungePx, x, y]);

  // Hit: flash, slide back a step, zoom on a crit.
  useEffect(() => {
    if (hitTick === 0) return;
    flash.value = withSequence(
      withTiming(timing.hitFlashOpacity, { duration: timing.hitFlashMs * 0.35 }),
      withTiming(0, { duration: timing.hitFlashMs * 0.65 }),
    );
    if (timing.knockbackPx > 0) {
      x.value = withSequence(withTiming(-dir * timing.knockbackPx, { duration: 90 }), withSpring(0, { damping: 9, stiffness: 160 }));
    }
    if (crit && timing.critZoom !== 1) {
      scale.value = withSequence(withTiming(timing.critZoom, { duration: 110 }), withSpring(1, { damping: 8 }));
    }
  }, [crit, dir, flash, hitTick, scale, timing.critZoom, timing.hitFlashMs, timing.hitFlashOpacity, timing.knockbackPx, x]);

  // Ending: a beaten monster poofs (shrink, spin, fade); one that wins hops away off the stage.
  useEffect(() => {
    if (ending === 'none') return;
    const d = { duration: timing.defeatMs, easing: Easing.in(Easing.quad) };
    if (ending === 'defeated') {
      scale.value = withTiming(0.2, d);
      opacity.value = withTiming(0, d);
    } else {
      x.value = withSequence(withTiming(-dir * 20, { duration: 140 }), withTiming(-dir * 260, d));
      y.value = withSequence(withTiming(-30, { duration: 140 }), withTiming(10, d));
      opacity.value = withDelay(140, withTiming(0, d));
    }
  }, [dir, ending, opacity, scale, timing.defeatMs, x, y]);

  const body = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: x.value },
      { translateY: y.value + bob.value },
      { scale: scale.value },
      { rotate: ending === 'defeated' ? `${(1 - opacity.value) * 120}deg` : '0deg' },
    ],
  }));
  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value }));
  const shadow = useAnimatedStyle(() => ({
    opacity: 0.28 * opacity.value,
    transform: [{ translateX: x.value }, { scaleX: 1 + bob.value / 40 }],
  }));

  let art: ReactNode;
  if (sprite) {
    art = (
      <View style={{ width: size, height: size }}>
        <Image source={sprite} style={{ width: size, height: size }} resizeMode="contain" accessibilityIgnoresInvertColors />
        <Animated.Image
          source={sprite}
          style={[StyleSheet.absoluteFill, { width: size, height: size, tintColor: '#FFFFFF' }, flashStyle]}
          resizeMode="contain"
        />
      </View>
    );
  } else if (portrait) {
    const d = size * 0.78;
    art = (
      <View style={[styles.ring, { width: d, height: d, borderRadius: d / 2 }]}>
        <Image source={portrait} style={{ width: d, height: d }} accessibilityIgnoresInvertColors />
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF' }, flashStyle]} />
      </View>
    );
  } else if (fallback) {
    art = (
      <View>
        {fallback}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.flashBox, flashStyle]} />
      </View>
    );
  } else {
    art = <Text style={{ fontFamily: fonts.body, fontSize: size * 0.6 }}>{emoji ?? '👾'}</Text>;
  }

  return (
    <View style={[styles.wrap, { width: size, height: size }]} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <Animated.View style={[styles.shadow, { width: size * 0.6, height: size * 0.12, bottom: size * 0.02 }, shadow]} />
      <Animated.View style={[styles.center, body]}>{art}</Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'flex-end' },
  center: { alignItems: 'center', justifyContent: 'center' },
  ring: { borderWidth: 4, borderColor: colors.gold, overflow: 'hidden', backgroundColor: colors.parchment },
  flashBox: { backgroundColor: '#FFFFFF', borderRadius: 24 },
  shadow: { position: 'absolute', alignSelf: 'center', borderRadius: 999, backgroundColor: '#000000' },
});
