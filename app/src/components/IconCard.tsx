import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, font, fonts, radius, shadow, space, touch } from '@/theme/theme';

export interface IconCardProps {
  readonly icon: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly accessibilityLabel: string;
  readonly accessibilityHint?: string;
  readonly onPress?: () => void;
  /** Rendered under the title (buttons, badges). */
  readonly children?: ReactNode;
  /** Small control at the top-right corner (for example a ReadAloudButton). */
  readonly corner?: ReactNode;
  readonly tint?: string;
  readonly done?: boolean;
  readonly style?: StyleProp<ViewStyle>;
}

/** Big icon card used for quests, chapters, monsters and rewards. */
export function IconCard({
  icon,
  title,
  subtitle,
  accessibilityLabel,
  accessibilityHint,
  onPress,
  children,
  corner,
  tint = colors.parchment,
  done = false,
  style,
}: IconCardProps) {
  const body = (
    <>
      <View style={styles.row}>
        <View style={[styles.iconWrap, done && styles.iconDone]}>
          <Text style={styles.icon} accessible={false}>
            {icon}
          </Text>
        </View>
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {corner ? <View style={styles.corner}>{corner}</View> : null}
      </View>
      {children ? <View style={styles.children}>{children}</View> : null}
    </>
  );

  if (!onPress) {
    return (
      <View style={[styles.card, shadow, { backgroundColor: tint }, style]} accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.card, shadow, { backgroundColor: tint, opacity: pressed ? 0.85 : 1 }, style]}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 3,
    borderColor: colors.parchmentEdge,
    padding: space.lg,
    minHeight: touch.kid + 24,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.white,
    borderWidth: 3,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconDone: { borderColor: colors.leaf, backgroundColor: colors.leafLight },
  icon: { fontFamily: fonts.body, fontSize: 40 },
  text: { flex: 1 },
  title: { fontSize: font.large, fontFamily: fonts.heavy, color: colors.ink },
  subtitle: { fontFamily: fonts.body, fontSize: font.body, color: colors.inkSoft, marginTop: 2 },
  corner: { alignSelf: 'flex-start' },
  children: { marginTop: space.md },
});
