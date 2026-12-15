import { Redirect, Stack } from 'expo-router';

import { useParentModeActive } from '@/lib/hooks';
import { useSession } from '@/lib/session';
import { colors } from '@/theme/theme';

/**
 * Parent mode: a signed-in parent, or a shared device unlocked with the PIN (the unlock
 * expires after a few minutes, then the device drops back to kid mode).
 */
export default function ParentLayout() {
  const fid = useSession((s) => s.fid);
  const active = useParentModeActive();
  if (!fid || !active) return <Redirect href="/" />;

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.parchment } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="chore-new" options={{ presentation: 'modal' }} />
      <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
      <Stack.Screen name="goals" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
