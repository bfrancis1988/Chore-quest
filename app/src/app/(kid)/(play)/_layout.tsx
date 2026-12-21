import { Redirect, router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Text, View } from 'react-native';

import { HeroAvatar } from '@/components/HeroAvatar';
import { Tour, type TourStep } from '@/components/Tour';
import { usePlayers } from '@/lib/hooks';
import type { Member } from '@/lib/models';
import { useSession } from '@/lib/session';
import { kidTourKey } from '@/lib/tour';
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

// Tab order below: Quests 0, Hero 1, Adventure 2, Raid 3, Pet 4. No voice (off, Dec 20), so a
// grown-up can read these out to kids who can't read yet.
function kidSteps(kid: Member): readonly TourStep[] {
  const hero = <HeroAvatar heroClass={kid.heroClass} gender={kid.gender} grownUp={kid.role === 'parent'} size={96} accessibilityLabel={`${kid.nickname}'s hero`} />;
  return [
    { art: hero, title: `Hi, ${kid.nickname}!`, body: "I'm your hero. Every quest you do at home makes me stronger." },
    kid.role === 'parent'
      ? { tab: 0, art: '📜', title: 'Your goals', body: 'Here are your goals for today. Tap Done when you finish one; it counts right away.' }
      : { tab: 0, art: '📜', title: 'Your quests', body: 'Here are your quests for today. When you finish one, tap I did it! and show a grown-up.' },
    { tab: 2, art: '🗺️', title: 'Adventure', body: 'Quests give you Courage. Use it to sail to new islands and battle silly monsters!' },
    { tab: 1, art: '🛡️', title: 'Your hero', body: 'Win gear from battles and treasure chests. Put it on here to get stronger.' },
    { tab: 3, art: '🐉', title: 'Family Raid', body: 'Team up with your family. Every quest hits the big boss of the week!' },
    kid.role === 'parent'
      ? { tab: 5, art: '🔑', title: 'Parent tools', body: 'The Grown-ups tab takes you back to approvals, chores, rewards and settings.' }
      : { art: '🔒', title: 'Need a grown-up?', body: 'Tap Grown-ups at the top of the screen.' },
  ];
}

/** Kid tabs with big icons: Quests, Hero, Adventure, Raid, Pet. */
export default function PlayLayout() {
  const selectedKidId = useSession((s) => s.selectedKidId);
  const grownUpPicked = useSession((s) => s.grownUpPicked);
  const kids = usePlayers();
  if (!selectedKidId) return <Redirect href="/pick-hero" />;
  const kid = kids.data.find((k) => k.id === selectedKidId) ?? null;
  // A kid who was removed from the family goes back to the picker.
  if (!kids.loading && !kid) return <Redirect href="/pick-hero" />;
  // A grown-up's hero is only played after the PIN on the hero picker (Brad, Dec 21).
  if (kid?.role === 'parent' && !grownUpPicked) return <Redirect href="/pick-hero" />;
  return (
    <>
    {kid ? <Tour key={kid.id} tourKey={kidTourKey(kid.id)} steps={kidSteps(kid)} tabCount={kid.role === 'parent' ? 6 : 5} /> : null}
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
      <Tabs.Screen
        name="grownups"
        options={{
          // Only when a grown-up is playing their own hero: a 6th tab back to the parent tools (PIN asked).
          href: kid?.role === 'parent' ? undefined : null,
          title: 'Grown-ups',
          tabBarAccessibilityLabel: 'Grown-ups: parent tools',
          tabBarIcon: ({ focused }) => <BigTabIcon icon="🔑" focused={focused} />,
        }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push('/unlock');
          },
        }}
      />
    </Tabs>
    </>
  );
}
