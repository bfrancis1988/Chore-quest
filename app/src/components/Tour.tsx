import type { ReactNode } from 'react';
import { useState } from 'react';
import { Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BigButton } from '@/components/BigButton';
import { TextLink } from '@/components/ui';
import { useTours } from '@/lib/tour';
import { colors, font, fonts, radius, shadow, space } from '@/theme/theme';

export interface TourStep {
  readonly title: string;
  readonly body: string;
  /** Big picture at the top of the card: an emoji or a drawn element (a hero portrait). */
  readonly art?: ReactNode;
  /** Tab to point at, 0-based, out of `tabCount` equal tabs along the bottom. */
  readonly tab?: number;
}

/**
 * A short, skippable tour: one card at a time above the tab bar, with a gold arrow pointing at the
 * tab it talks about. Shows once per phone for its `tourKey`; Settings > "Show the tour again" resets it.
 */
export function Tour({
  tourKey,
  steps,
  tabCount = 5,
  tabBarHeight = 84,
}: {
  tourKey: string;
  steps: readonly TourStep[];
  tabCount?: number;
  /** Height of the tab bar the arrow points into (kid tabs 84, parent tabs 64). */
  tabBarHeight?: number;
}) {
  const seen = useTours((s) => s.seen[tourKey] === true);
  const hydrated = useTours((s) => s.hydrated);
  const markSeen = useTours((s) => s.markSeen);
  const [i, setI] = useState(0);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  if (!hydrated || seen || steps.length === 0) return null;
  const step = steps[Math.min(i, steps.length - 1)]!;
  const last = i >= steps.length - 1;
  const finish = () => {
    markSeen(tourKey);
    setI(0);
  };
  const tabBar = tabBarHeight + insets.bottom;
  const arrowLeft = step.tab !== undefined ? ((step.tab + 0.5) / tabCount) * width - 18 : null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={finish}>
      <View style={styles.dim}>
        <View style={[styles.card, shadow, { marginBottom: tabBar + 28 }]} accessibilityViewIsModal>
          {step.art ? <View style={styles.art}>{typeof step.art === 'string' ? <Text style={styles.emoji}>{step.art}</Text> : step.art}</View> : null}
          <Text accessibilityRole="header" style={styles.title}>
            {step.title}
          </Text>
          <Text style={styles.body}>{step.body}</Text>
          <View style={styles.dots} accessible accessibilityLabel={`Step ${i + 1} of ${steps.length}`}>
            {steps.map((_, n) => (
              <View key={n} style={[styles.dot, n === i && styles.dotOn]} />
            ))}
          </View>
          <BigButton label={last ? "Let's go!" : 'Next'} tone={last ? 'leaf' : 'royal'} onPress={() => (last ? finish() : setI(i + 1))} />
          <View style={styles.row}>
            {i > 0 ? <TextLink label="Back" onPress={() => setI(i - 1)} /> : <View />}
            {!last ? <TextLink label="Skip the tour" onPress={finish} /> : <View />}
          </View>
        </View>
        {arrowLeft !== null ? (
          <View pointerEvents="none" style={[styles.arrow, { left: arrowLeft, bottom: tabBar - 4 }]} accessible={false}>
            <Text style={styles.arrowText}>▼</Text>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: 'rgba(26, 49, 120, 0.55)', justifyContent: 'flex-end', paddingHorizontal: space.lg },
  card: {
    backgroundColor: colors.parchment,
    borderRadius: radius.xl,
    borderWidth: 4,
    borderColor: colors.gold,
    padding: space.xl,
    gap: space.md,
  },
  art: { alignItems: 'center' },
  emoji: { fontFamily: fonts.body, fontSize: 56 },
  title: { fontFamily: fonts.display, fontSize: font.title, color: colors.royalDark, textAlign: 'center' },
  body: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 24, color: colors.ink, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.parchmentEdge, opacity: 0.5 },
  dotOn: { backgroundColor: colors.berry, opacity: 1, width: 20 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  arrow: { position: 'absolute', width: 36, alignItems: 'center' },
  arrowText: { fontSize: 30, color: colors.gold, textShadowColor: colors.royalDark, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
});
