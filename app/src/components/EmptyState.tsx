import { StyleSheet, Text, View } from 'react-native';

import { BigButton } from '@/components/BigButton';
import { colors, font, fonts, radius, space } from '@/theme/theme';

/**
 * What an empty list shows (Brad, Dec 20: friendlier, with a button). A picture, one warm line on what
 * goes here, and, when there is somewhere to go, one button that takes you there.
 */
export function EmptyState({
  art,
  title,
  body,
  action,
}: {
  art: string;
  title: string;
  body?: string;
  action?: { label: string; icon?: string; onPress: () => void };
}) {
  return (
    <View style={styles.box}>
      <Text style={styles.art} accessible={false}>
        {art}
      </Text>
      <Text style={styles.title}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {action ? <BigButton label={action.label} icon={action.icon} tone="royal" onPress={action.onPress} style={styles.button} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.parchment,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.parchmentEdge,
    padding: space.xl,
  },
  art: { fontFamily: fonts.body, fontSize: 48 },
  title: { fontFamily: fonts.display, fontSize: font.large, color: colors.royalDark, textAlign: 'center' },
  body: { fontFamily: fonts.bold, fontSize: font.body, lineHeight: 24, color: colors.inkSoft, textAlign: 'center' },
  button: { alignSelf: 'stretch', marginTop: space.sm },
});
