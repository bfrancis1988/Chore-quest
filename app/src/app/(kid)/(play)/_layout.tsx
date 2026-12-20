import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Text, View } from 'react-native';

import { useSession } from '@/lib/session';
import { colors, fonts } from '@/theme/theme';

/** Storybook tab icon: the open tab sits on a royal tile with a gold edge. */
function BigTabIcon({ icon, focused }: { icon: string; focused: boolean }) {
  return (
    <View
      style={{
        width: 52,
        height: 42,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: focused ? colors.royal : 'transparent',
        borderBottomWidth: focused ? 3 : 0,
        borderBottomColor: colors.gold,
      }}
    >
      <Text style={{ fontFamily: fonts.body, fontSize: focused ? 28 : 26, opacity: focused ? 1 : 0.75 }}>{icon}</Text>
    </View>
  );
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
        tabBarLabelStyle: { fontSize: 13, fontFamily: fonts.heavy },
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
