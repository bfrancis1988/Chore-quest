import { Pressable, StyleSheet, Text } from 'react-native';

import { READ_ALOUD_ON, readAloud } from '@/lib/speech';
import { colors, fonts, shadow, touch } from '@/theme/theme';

export interface ReadAloudButtonProps {
  /** What to say. */
  readonly text: string;
  /** Short description for screen readers, e.g. "Read the quest out loud". */
  readonly accessibilityLabel?: string;
  readonly size?: number;
}

/** Speaker button for pre-readers. */
export function ReadAloudButton({ text, accessibilityLabel, size = touch.kid }: ReadAloudButtonProps) {
  // Hidden while the read-aloud voice is off (see READ_ALOUD_ON).
  if (!READ_ALOUD_ON) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? 'Read out loud'}
      hitSlop={8}
      onPress={() => readAloud(text)}
      style={({ pressed }) => [
        styles.btn,
        shadow,
        { width: size, height: size, borderRadius: size / 2, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Text style={{ fontFamily: fonts.body, fontSize: size * 0.45 }}>🔊</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    backgroundColor: colors.royalLight,
    borderWidth: 3,
    borderColor: colors.royal,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
