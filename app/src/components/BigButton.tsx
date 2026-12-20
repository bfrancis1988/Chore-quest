import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { font, fonts, radius, shadow, space, tones, touch, type ButtonTone } from '@/theme/theme';

export interface BigButtonProps {
  readonly label: string;
  readonly onPress: () => void;
  /** Spoken by screen readers. Defaults to the label. */
  readonly accessibilityLabel?: string;
  readonly accessibilityHint?: string;
  readonly icon?: string;
  /** A drawn icon (for example the Google logo); shown in place of `icon`. */
  readonly iconNode?: ReactNode;
  readonly tone?: ButtonTone;
  /** 'kid' = extra large for small hands. */
  readonly size?: 'parent' | 'kid';
  readonly disabled?: boolean;
  readonly busy?: boolean;
  readonly style?: StyleProp<ViewStyle>;
}

export function BigButton({
  label,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  icon,
  iconNode,
  tone = 'gold',
  size = 'parent',
  disabled = false,
  busy = false,
  style,
}: BigButtonProps) {
  const t = tones[tone];
  const kid = size === 'kid';
  const inactive = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
        onPress();
      }}
      style={({ pressed }) => [
        styles.base,
        shadow,
        {
          backgroundColor: t.bg,
          borderColor: t.edge,
          minHeight: kid ? touch.kid + 8 : touch.parent + 4,
          borderRadius: kid ? radius.xl : radius.lg,
          opacity: inactive ? 0.55 : 1,
          transform: [{ translateY: pressed ? 2 : 0 }, { scale: pressed ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      <View style={styles.row}>
        {busy ? <ActivityIndicator color={t.text} /> : null}
        {!busy && iconNode ? iconNode : null}
        {!busy && !iconNode && icon ? <Text style={[styles.icon, { fontFamily: fonts.body, fontSize: kid ? 30 : 22 }]}>{icon}</Text> : null}
        <Text style={[styles.label, { color: t.text, fontFamily: fonts.body, fontSize: kid ? font.title : font.large }]} numberOfLines={2}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 3,
    borderBottomWidth: 6,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  icon: { textAlign: 'center' },
  label: { fontFamily: fonts.display, textAlign: 'center' },
});
