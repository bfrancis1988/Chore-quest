// Battle effects: particle bursts, floating damage numbers, the boss banner and the loot reveal.
// Each effect plays once when mounted; give it a fresh key to play it again. Bursts and numbers are
// ported from Emerald Crown's ParticlePuff and DamageNumber; the loot reveal borrows Ember Crown's
// summon-crystal idea (glow, spin, pop) in a short kid-sized form.

import { useEffect, useMemo, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { burstVector, type BattleTiming, type MoveFx } from '@/lib/battleFx';
import { colors, font, fonts } from '@/theme/theme';

// ---------- particle burst ----------

export function Burst({ fx, timing }: { fx: MoveFx; timing: BattleTiming }) {
  const parts = useMemo(() => Array.from({ length: fx.count }, (_, i) => burstVector(i, fx.count, timing.burstTravelPx)), [fx.count, timing.burstTravelPx]);
  return (
    <View pointerEvents="none" style={styles.fill}>
      {parts.map((p, i) => (
        <Particle key={i} dx={p.dx} dy={p.dy} fx={fx} ms={timing.burstMs} delay={(i % 3) * 25} />
      ))}
    </View>
  );
}

function Particle({ dx, dy, fx, ms, delay }: { dx: number; dy: number; fx: MoveFx; ms: number; delay: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withTiming(1, { duration: ms, easing: Easing.out(Easing.cubic) }));
  }, [delay, ms, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.6 ? 1 : 1 - (t.value - 0.6) / 0.4,
    transform: [{ translateX: dx * t.value }, { translateY: dy * t.value }, { scale: 0.6 + t.value * 0.6 }],
  }));
  return fx.glyph ? (
    <Animated.Text style={[styles.glyph, style]}>{fx.glyph}</Animated.Text>
  ) : (
    <Animated.View style={[styles.spark, { backgroundColor: fx.color, shadowColor: fx.color }, style]} />
  );
}

// ---------- floating damage number ----------

export function DamagePop({ value, crit, tone, timing }: { value: number; crit: boolean; tone: 'hit' | 'hurt'; timing: BattleTiming }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: timing.damageFloatMs, easing: Easing.out(Easing.quad) });
  }, [t, timing.damageFloatMs]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value < 0.7 ? 1 : 1 - (t.value - 0.7) / 0.3,
    transform: [{ translateY: -timing.damageRisePx * t.value }, { scale: crit ? 1 + Math.min(t.value * 4, 1) * 0.35 : 1 }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.popWrap, style]}>
      <Text style={[styles.pop, { color: tone === 'hit' ? colors.gold : '#FF5A5A', fontFamily: fonts.body, fontSize: crit ? font.title * 1.5 : font.title * 1.15 }]}>
        -{value}
      </Text>
      {crit ? <Text style={styles.crit}>CRIT!</Text> : null}
    </Animated.View>
  );
}

// ---------- screen shake for crits ----------

export function Shake({ tick, px, children }: { tick: number; px: number; children: ReactNode }) {
  const x = useSharedValue(0);
  useEffect(() => {
    if (tick === 0 || px === 0) return;
    x.value = withSequence(
      withTiming(-px, { duration: 40 }),
      withRepeat(withTiming(px, { duration: 60 }), 4, true),
      withTiming(0, { duration: 40 }),
    );
  }, [px, tick, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

// ---------- boss banner ----------

export function BossBanner({ title, name, timing }: { title: string; name: string; timing: BattleTiming }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withSequence(
      withSpring(1, { damping: 12 }),
      withDelay(timing.bannerMs, withTiming(0, { duration: 300 })),
    );
  }, [t, timing.bannerMs]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, t.value * 1.4),
    transform: [{ translateY: (1 - t.value) * -60 }, { scale: 0.85 + t.value * 0.15 }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.banner, style]} accessibilityLiveRegion="polite">
      <Text style={styles.bannerTitle}>{title}</Text>
      <Text style={styles.bannerName}>{name}</Text>
    </Animated.View>
  );
}

// ---------- loot reveal ----------

export function LootReveal({ color, children }: { color: string; children: ReactNode }) {
  const pop = useSharedValue(0);
  const spin = useSharedValue(0);
  useEffect(() => {
    pop.value = withDelay(120, withSpring(1, { damping: 9, stiffness: 140 }));
    spin.value = withRepeat(withTiming(1, { duration: 4000, easing: Easing.linear }), -1);
  }, [pop, spin]);
  const item = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }, { rotate: `${(1 - pop.value) * -25}deg` }] }));
  const glow = useAnimatedStyle(() => ({ opacity: 0.55 * pop.value, transform: [{ rotate: `${spin.value * 360}deg` }, { scale: 0.6 + pop.value * 0.4 }] }));
  return (
    <View style={styles.lootWrap}>
      <Animated.View style={[styles.rays, { borderColor: color }, glow]}>
        {[0, 45, 90, 135].map((r) => (
          <View key={r} style={[styles.ray, { backgroundColor: color, transform: [{ rotate: `${r}deg` }] }]} />
        ))}
      </Animated.View>
      <Animated.View style={item}>{children}</Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  spark: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  glyph: { position: 'absolute', fontFamily: fonts.body, fontSize: 22 },
  popWrap: { position: 'absolute', top: -6, left: 0, right: 0, alignItems: 'center' },
  pop: {
    fontFamily: fonts.black,
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  crit: {
    fontSize: font.large,
    fontFamily: fonts.black,
    color: colors.white,
    backgroundColor: colors.berry,
    paddingHorizontal: 10,
    borderRadius: 10,
    overflow: 'hidden',
  },
  banner: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(26, 49, 120, 0.92)',
    borderColor: colors.gold,
    borderWidth: 3,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 20,
  },
  bannerTitle: { color: colors.goldLight, fontFamily: fonts.black, fontSize: font.large, letterSpacing: 1 },
  bannerName: { color: colors.white, fontFamily: fonts.black, fontSize: font.title },
  lootWrap: { width: 170, height: 170, alignItems: 'center', justifyContent: 'center' },
  rays: { position: 'absolute', width: 170, height: 170, borderRadius: 85, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 6, height: 170, borderRadius: 3, opacity: 0.45 },
});
