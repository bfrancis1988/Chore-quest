import { Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Nunito_600SemiBold, Nunito_700Bold, Nunito_800ExtraBold, Nunito_900Black } from '@expo-google-fonts/nunito';
import { useFonts } from 'expo-font';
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
  // A font that fails to load falls back to the system font, so the app still opens.
  const [fontsLoaded, fontError] = useFonts({
    Fredoka_600SemiBold,
    Fredoka_700Bold,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Nunito_900Black,
  });
  const fontsReady = fontsLoaded || fontError !== null;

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
    if (status !== 'loading' && fontsReady) SplashScreen.hideAsync().catch(() => undefined);
  }, [status, fontsReady]);

  if (!fontsReady) return null;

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
