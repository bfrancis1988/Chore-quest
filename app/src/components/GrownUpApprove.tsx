import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ApprovePinSheet } from '@/components/ApprovePinSheet';
import { BigButton } from '@/components/BigButton';
import { Notice } from '@/components/ui';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/**
 * On the kid's quest board: every quest still waiting for a grown-up, with one button that opens the
 * PIN pop-up for all of them, so a grown-up can approve later without switching to parent mode.
 */
export function GrownUpApprove({ pendingIds, kidName }: { pendingIds: readonly string[]; kidName: string }) {
  const [asking, setAsking] = useState(false);
  const [done, setDone] = useState<number | null>(null);

  if (pendingIds.length === 0) {
    return done !== null ? <Notice tone="ok">{`Approved ${done} quest${done === 1 ? '' : 's'}. Great job, ${kidName}!`}</Notice> : null;
  }

  return (
    <View style={styles.box}>
      <Text style={styles.title}>
        {pendingIds.length} quest{pendingIds.length === 1 ? '' : 's'} waiting for a grown-up
      </Text>
      <BigButton
        label="Grown-up: approve"
        icon="🔑"
        tone="gold"
        accessibilityHint="A grown-up types the family PIN to approve these quests"
        onPress={() => setAsking(true)}
      />
      <ApprovePinSheet
        ids={asking ? pendingIds : null}
        onClose={() => setAsking(false)}
        onApproved={(n) => {
          setDone(n);
          setAsking(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.parchment,
    borderRadius: radius.lg,
    borderWidth: 3,
    borderColor: colors.gold,
    padding: space.lg,
    gap: space.md,
  },
  title: { fontFamily: fonts.display, fontSize: font.large, color: colors.royalDark, textAlign: 'center' },
});
