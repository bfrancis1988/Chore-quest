import { StyleSheet, Text, View } from 'react-native';

import { colors, font, fonts, space } from '@/theme/theme';

export interface ProgressBarProps {
  readonly value: number;
  readonly max: number;
  readonly label?: string;
  /** Text inside/next to the bar, e.g. "120 / 200 XP". */
  readonly caption?: string;
  readonly color?: string;
  readonly height?: number;
  readonly accessibilityLabel: string;
}

export function ProgressBar({
  value,
  max,
  label,
  caption,
  color = colors.leaf,
  height = 22,
  accessibilityLabel,
}: ProgressBarProps) {
  const safeMax = Math.max(1, max);
  const clamped = Math.min(Math.max(0, value), safeMax);
  const pct = (clamped / safeMax) * 100;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: safeMax, now: clamped, text: caption }}
    >
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.track, { height, borderRadius: height / 2 }]}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: color, borderRadius: height / 2 }]} />
      </View>
      {caption ? <Text style={styles.caption}>{caption}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: font.body, fontFamily: fonts.bold, color: colors.ink, marginBottom: space.xs },
  track: {
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.parchmentEdge,
    overflow: 'hidden',
  },
  fill: { height: '100%' },
  caption: { fontSize: font.small, color: colors.inkSoft, marginTop: 2, fontFamily: fonts.body },
});
