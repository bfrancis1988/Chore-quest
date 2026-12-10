import { Stack } from 'expo-router';

import { colors } from '@/theme/theme';

export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerTitle: '',
        headerTransparent: true,
        headerTintColor: colors.royal,
        contentStyle: { backgroundColor: colors.parchment },
      }}
    >
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
    </Stack>
  );
}
