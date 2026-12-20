import { Tabs } from 'expo-router/js-tabs';
import { Text } from 'react-native';

import { Tour, type TourStep } from '@/components/Tour';
import { PARENT_TOUR } from '@/lib/tour';
import { colors, fonts } from '@/theme/theme';

function TabIcon({ icon, focused }: { icon: string; focused: boolean }) {
  return <Text style={{ fontFamily: fonts.body, fontSize: focused ? 26 : 22, opacity: focused ? 1 : 0.7 }}>{icon}</Text>;
}

// Tab order below: Today 0, Chores 1, Rewards 2, Family 3, Settings 4.
const PARENT_STEPS: readonly TourStep[] = [
  { art: '🏰', title: 'Welcome to Chore Legends!', body: 'Your kids do real chores at home, and their heroes grow stronger. Here is the one-minute tour.' },
  { tab: 1, art: '📜', title: 'Chores', body: "Your kids' quests live here. Edit the starter chores or add your own: chores, or goals like playing outside or reading." },
  { tab: 0, art: '✅', title: 'Today', body: 'When a kid finishes, you approve it here. Or right on their screen: the PIN pops up when they tap I did it!' },
  { tab: 2, art: '⭐', title: 'Rewards', body: 'Quests earn stars. You choose what stars buy: a treat, screen time, an outing.' },
  { tab: 3, art: '👨‍👩‍👧', title: 'Family', body: "Add kids here and pair a kid's own phone or tablet. You can make a hero for yourself here too." },
  { art: '🛡️', title: 'Hand it over', body: 'Tap Kid mode at the top to let a kid play. To come back, they tap Grown-ups and you enter your PIN.' },
];

/** Parent tabs: Today, Chores, Rewards, Family, Settings. */
export default function ParentTabsLayout() {
  return (
    <>
    <Tour tourKey={PARENT_TOUR} steps={PARENT_STEPS} tabBarHeight={64} />
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.royal,
        tabBarInactiveTintColor: colors.inkSoft,
        tabBarStyle: { backgroundColor: colors.white, borderTopColor: colors.parchmentDeep, minHeight: 64 },
        tabBarLabelStyle: { fontSize: 13, fontFamily: fonts.bold },
        sceneStyle: { backgroundColor: colors.parchment },
      }}
    >
      <Tabs.Screen
        name="today"
        options={{
          title: 'Today',
          tabBarAccessibilityLabel: 'Today: approvals',
          tabBarIcon: ({ focused }) => <TabIcon icon="✅" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="chores"
        options={{
          title: 'Chores',
          tabBarAccessibilityLabel: 'Chores',
          tabBarIcon: ({ focused }) => <TabIcon icon="📜" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="rewards"
        options={{
          title: 'Rewards',
          tabBarAccessibilityLabel: 'Rewards',
          tabBarIcon: ({ focused }) => <TabIcon icon="⭐" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="family"
        options={{
          title: 'Family',
          tabBarAccessibilityLabel: 'Family',
          tabBarIcon: ({ focused }) => <TabIcon icon="🏰" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarAccessibilityLabel: 'Settings',
          tabBarIcon: ({ focused }) => <TabIcon icon="⚙️" focused={focused} />,
        }}
      />
    </Tabs>
    </>
  );
}
