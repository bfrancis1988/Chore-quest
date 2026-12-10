import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useParentModeActive } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { colors } from '@/theme/theme';

/** Entry: sends each person to the right place based on auth state, claims and mode. */
export default function Index() {
  const status = useSession((s) => s.status);
  const fid = useSession((s) => s.fid);
  const isAnonymous = useSession((s) => s.isAnonymous);
  const selectedKidId = useSession((s) => s.selectedKidId);
  const parentMode = useParentModeActive();

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.parchment }}>
        <ActivityIndicator size="large" color={colors.royal} accessibilityLabel="Loading" />
      </View>
    );
  }
  if (status === 'signedOut') return <Redirect href="/welcome" />;
  if (!fid) return <Redirect href={isAnonymous ? '/join' : '/create-family'} />;
  if (parentMode) return <Redirect href="/today" />;
  return <Redirect href={selectedKidId ? '/quests' : '/pick-hero'} />;
}
