import { Redirect, Stack } from 'expo-router';

import { useSession } from '@/lib/session';
import { colors } from '@/theme/theme';

/** Kid mode: no prices, no ads, no strangers. The lock icon opens the parent PIN pad. */
export default function KidLayout() {
  const fid = useSession((s) => s.fid);
  if (!fid) return <Redirect href="/" />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sky } }}>
      <Stack.Screen name="pick-hero" />
      <Stack.Screen name="(play)" />
      <Stack.Screen name="battle" options={{ gestureEnabled: false }} />
      <Stack.Screen name="gear" />
      <Stack.Screen name="shop" />
    </Stack>
  );
}
