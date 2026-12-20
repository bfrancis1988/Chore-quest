import { router } from 'expo-router';
import { ImageBackground, Pressable, StyleSheet, Text, View } from 'react-native';

import { ISLAND_IMAGES } from '@/lib/mapArt';

import { useFamily } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { colors, fonts, font, radius, space } from '@/theme/theme';

/** Title row for parent tabs, with "Kid mode" and, on shared devices, "Lock". */
export function ParentHeader({ title }: { title: string }) {
  const role = useSession((s) => s.role);
  const family = useFamily();
  return (
    <ImageBackground source={ISLAND_IMAGES['hearthhaven']} resizeMode="cover" style={styles.band} imageStyle={styles.art} accessibilityIgnoresInvertColors>
      <View style={styles.wash} pointerEvents="none" />
      <View style={{ flex: 1 }}>
        {family.data ? <Text style={styles.family}>{family.data.name}</Text> : null}
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={role === 'device' ? 'Lock parent mode and go back to kid mode' : 'Switch to kid mode'}
        hitSlop={8}
        onPress={() => {
          useSession.getState().enterKidMode();
          router.replace('/pick-hero');
        }}
        style={({ pressed }) => [styles.kidBtn, { opacity: pressed ? 0.85 : 1 }]}
      >
        <Text style={styles.kidBtnText}>{role === 'device' ? 'Lock' : 'Kid mode'}</Text>
      </Pressable>
    </ImageBackground>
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
  // Royal band across the top of every parent tab (Storybook look); bleeds past Scene's padding.
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.royal,
    borderBottomWidth: 4,
    borderBottomColor: colors.gold,
    marginHorizontal: -space.lg,
    marginTop: -space.lg,
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
    paddingBottom: space.md,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    overflow: 'hidden',
  },
  art: { opacity: 0.95 },
  wash: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(26, 49, 120, 0.6)' },
  family: { fontFamily: fonts.bold, fontSize: font.small, color: colors.royalLight },
  title: {
    fontFamily: fonts.display,
    fontSize: font.title + 4,
    color: colors.white,
    textShadowColor: colors.royalDark,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
  kidBtn: {
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: colors.gold,
    borderRadius: radius.md,
    borderBottomWidth: 3,
    borderBottomColor: colors.goldDark,
    paddingHorizontal: space.md,
  },
  kidBtnText: { fontFamily: fonts.display, fontSize: font.body, color: colors.ink },
  notice: { backgroundColor: colors.royalLight, borderRadius: 12, padding: space.md },
  noticeText: { fontFamily: fonts.body, fontSize: font.body, color: colors.ink },
});
