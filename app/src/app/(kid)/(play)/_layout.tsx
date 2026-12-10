import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Text } from 'react-native';

import { useSession } from '@/lib/session';
import { colors } from '@/theme/theme';

function BigTabIcon({ icon, focused }: { icon: string; focused: boolean }) {
  return <Text style={{ fontSize: focused ? 36 : 30, opacity: focused ? 1 : 0.75 }}>{icon}</Text>;
}

/** Kid tabs with big icons: Quests, Hero, Adventure, Raid, Pet. */
export default function PlayLayout() {
  const selectedKidId = useSession((s) => s.selectedKidId);
  if (!selectedKidId) return <Redirect href="/pick-hero" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.royalDark,
        tabBarInactiveTintColor: colors.inkSoft,
        tabBarStyle: {
          backgroundColor: colors.parchment,
          borderTopColor: colors.gold,
          borderTopWidth: 3,
          minHeight: 84,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 14, fontWeight: '800' },
        sceneStyle: { backgroundColor: colors.sky },
      }}
    >
      <Tabs.Screen
        name="quests"
        options={{ title: 'Quests', tabBarAccessibilityLabel: 'Quests', tabBarIcon: ({ focused }) => <BigTabIcon icon="📜" focused={focused} /> }}
      />
      <Tabs.Screen
        name="hero"
        options={{ title: 'Hero', tabBarAccessibilityLabel: 'My hero', tabBarIcon: ({ focused }) => <BigTabIcon icon="🛡️" focused={focused} /> }}
      />
      <Tabs.Screen
        name="adventure"
        options={{ title: 'Adventure', tabBarAccessibilityLabel: 'Adventure map', tabBarIcon: ({ focused }) => <BigTabIcon icon="🗺️" focused={focused} /> }}
      />
      <Tabs.Screen
        name="raid"
        options={{ title: 'Raid', tabBarAccessibilityLabel: 'Family Raid', tabBarIcon: ({ focused }) => <BigTabIcon icon="🐉" focused={focused} /> }}
      />
      <Tabs.Screen
        name="pet"
        options={{ title: 'Pet', tabBarAccessibilityLabel: 'My pet', tabBarIcon: ({ focused }) => <BigTabIcon icon="🥚" focused={focused} /> }}
      />
    </Tabs>
  );
}
