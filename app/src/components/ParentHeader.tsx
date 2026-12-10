import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { TextLink, Title } from '@/components/ui';
import { useFamily } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { colors, font, space } from '@/theme/theme';

/** Title row for parent tabs, with "Kid mode" and, on shared devices, "Lock". */
export function ParentHeader({ title }: { title: string }) {
  const role = useSession((s) => s.role);
  const family = useFamily();
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Title>{title}</Title>
        {family.data ? <Text style={styles.family}>{family.data.name}</Text> : null}
      </View>
      <TextLink
        label={role === 'device' ? 'Lock' : 'Kid mode'}
        accessibilityLabel={role === 'device' ? 'Lock parent mode and go back to kid mode' : 'Switch to kid mode'}
        onPress={() => {
          useSession.getState().enterKidMode();
          router.replace('/pick-hero');
        }}
      />
    </View>
  );
}

/** Shown on a shared device where an action needs the parent's own phone (parent account). */
export function ParentPhoneOnly({ what }: { what: string }) {
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>To {what}, use Chore Legends on a parent's phone.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  family: { fontSize: font.body, color: colors.inkSoft, fontWeight: '600' },
  notice: { backgroundColor: colors.royalLight, borderRadius: 12, padding: space.md },
  noticeText: { fontSize: font.body, color: colors.ink },
});
