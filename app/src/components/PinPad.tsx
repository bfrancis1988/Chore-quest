import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, font, fonts, radius, shadow, space } from '@/theme/theme';

export interface PinPadProps {
  readonly title: string;
  readonly onComplete: (pin: string) => Promise<boolean> | boolean;
  readonly error?: string | null;
  readonly busy?: boolean;
  readonly length?: number;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const;

/** 4-digit parent PIN pad. Calls onComplete when the last digit is typed; clears on failure. */
export function PinPad({ title, onComplete, error, busy = false, length = 4 }: PinPadProps) {
  const [pin, setPin] = useState('');

  const press = (key: (typeof KEYS)[number]) => {
    if (busy) return;
    Haptics.selectionAsync().catch(() => undefined);
    if (key === 'clear') return setPin('');
    if (key === 'back') return setPin((p) => p.slice(0, -1));
    const next = (pin + key).slice(0, length);
    setPin(next);
    if (next.length === length) {
      Promise.resolve(onComplete(next))
        .then((ok) => {
          if (!ok) setPin('');
        })
        .catch(() => setPin(''));
    }
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.dots} accessible accessibilityLabel={`${pin.length} of ${length} digits entered`}>
        {Array.from({ length }, (_, i) => (
          <View key={i} style={[styles.dot, i < pin.length && styles.dotFilled]} />
        ))}
      </View>
      <View style={styles.status}>
        {busy ? <ActivityIndicator color={colors.royal} /> : null}
        {!busy && error ? (
          <Text style={styles.error} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </View>
      <View style={styles.grid}>
        {KEYS.map((key) => {
          const label = key === 'clear' ? 'Clear' : key === 'back' ? '⌫' : key;
          const a11y = key === 'clear' ? 'Clear PIN' : key === 'back' ? 'Delete last digit' : `Digit ${key}`;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityLabel={a11y}
              onPress={() => press(key)}
              style={({ pressed }) => [styles.key, shadow, pressed && styles.keyPressed]}
            >
              <Text style={[styles.keyText, key === 'clear' && styles.keyTextSmall]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.lg },
  title: { fontSize: font.title, fontFamily: fonts.heavy, color: colors.ink, textAlign: 'center' },
  dots: { flexDirection: 'row', gap: space.lg },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    borderColor: colors.royal,
    backgroundColor: colors.white,
  },
  dotFilled: { backgroundColor: colors.royal },
  status: { minHeight: 28, justifyContent: 'center' },
  error: { color: colors.berry, fontSize: font.body, fontFamily: fonts.bold, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', width: 300, justifyContent: 'center', gap: space.md },
  key: {
    width: 84,
    height: 72,
    borderRadius: radius.lg,
    backgroundColor: colors.parchment,
    borderWidth: 3,
    borderColor: colors.parchmentEdge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: { backgroundColor: colors.goldLight },
  keyText: { fontSize: font.title, fontFamily: fonts.heavy, color: colors.ink },
  keyTextSmall: { fontFamily: fonts.body, fontSize: font.body },
});
