import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { startAuthListener } from '@/lib/auth';
import { recordError } from '@/lib/crash';
import { useSession } from '@/lib/session';
import { colors } from '@/theme/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const status = useSession((s) => s.status);

  useEffect(() => {
    try {
      return startAuthListener();
    } catch (e: unknown) {
      recordError(e, 'root.startAuthListener');
      useSession.getState().setSignedOut();
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync().catch(() => undefined);
  }, [status]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.parchment } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(parent)" />
        <Stack.Screen name="(kid)" />
        <Stack.Screen name="unlock" options={{ presentation: 'modal' }} />
      </Stack>
    </>
  );
}
