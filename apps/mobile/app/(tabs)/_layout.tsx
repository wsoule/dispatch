import type { ApiClient } from '@dispatch/client';
import { router, Tabs, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { type ColorValue, Image } from 'react-native';

import { TAB_ICONS, type TabGlyph } from '../../src/icons';
import { useLive } from '../../src/live';
import { useSettings } from '../../src/settings';
import { font, size, useColours } from '../../src/theme';

interface TabIconProps {
  color: ColorValue;
  size: number;
  focused: boolean;
}

const countOpen = (client: ApiClient) =>
  client.openDecisions().then((r) => r.items.length);

// A tab's icon in the colour the tab bar hands it, at the heavier weight
// while its tab is selected (src/icons.ts).
function tabIcon(glyph: TabGlyph) {
  return function TabIcon({ color, size: side, focused }: TabIconProps) {
    return (
      <Image
        source={focused ? glyph.active : glyph.idle}
        style={{ width: side, height: side, tintColor: color }}
      />
    );
  };
}

// Made once, so a re-render of the layout does not remount the icons.
const ICONS = {
  needsYou: tabIcon(TAB_ICONS.needsYou),
  runs: tabIcon(TAB_ICONS.runs),
  overseer: tabIcon(TAB_ICONS.overseer),
  review: tabIcon(TAB_ICONS.review),
  settings: tabIcon(TAB_ICONS.settings),
};

export default function TabsLayout() {
  const c = useColours();
  // The Needs you count as the tab's badge, in amber: waiting on you.
  const open = useLive(countOpen, ['decisions.changed', 'inbox.changed']);
  const badge = (open.data ?? 0) > 0 ? open.data : undefined;

  // Once per launch, move to the tab Settings › Open to names. Only from the
  // plain launch route: a notification or link that opened somewhere else
  // keeps its screen.
  const { startTab } = useSettings().prefs;
  const pathname = usePathname();
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (pathname === '/' && startTab !== 'index')
      router.navigate(`/${startTab}`);
  }, [pathname, startTab]);
  return (
    <Tabs
      screenOptions={{
        sceneStyle: { backgroundColor: c.bg },
        headerStyle: { backgroundColor: c.bg },
        headerShadowVisible: false,
        headerTitleAlign: 'left',
        headerTitleStyle: {
          color: c.text,
          fontFamily: font.semibold,
          fontSize: size.title,
        },
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        tabBarActiveTintColor: c.accentInk,
        tabBarInactiveTintColor: c.text3,
        tabBarLabelStyle: { fontFamily: font.medium },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Needs you',
          tabBarIcon: ICONS.needsYou,
          ...(badge === undefined ? {} : { tabBarBadge: badge }),
          tabBarBadgeStyle: {
            backgroundColor: c.amber,
            color: c.onRed,
            fontFamily: font.semibold,
          },
        }}
      />
      <Tabs.Screen
        name="runs"
        options={{ title: 'Runs', tabBarIcon: ICONS.runs }}
      />
      <Tabs.Screen
        name="overseer"
        options={{ title: 'Overseer', tabBarIcon: ICONS.overseer }}
      />
      <Tabs.Screen
        name="review"
        options={{ title: 'Review', tabBarIcon: ICONS.review }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: 'Settings', tabBarIcon: ICONS.settings }}
      />
    </Tabs>
  );
}
