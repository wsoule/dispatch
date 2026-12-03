import type { ApiClient } from '@dispatch/client';
import { Tabs } from 'expo-router';
import { type ColorValue, Image, type ImageSourcePropType } from 'react-native';

import botIcon from '../../assets/icons/bot.png';
import gitMergeIcon from '../../assets/icons/git-merge.png';
import historyIcon from '../../assets/icons/history.png';
import inboxIcon from '../../assets/icons/inbox.png';
import settingsIcon from '../../assets/icons/settings.png';
import { useLive } from '../../src/live';
import { font, size, useColours } from '../../src/theme';

interface TabIconProps {
  color: ColorValue;
  size: number;
}

const countOpen = (client: ApiClient) =>
  client.openDecisions().then((r) => r.items.length);

// A tab's icon, drawn in the colour the tab bar hands it. The images are the
// Lucide icons the desktop sidebar uses (lucide.dev, ISC), as PNGs so the app
// needs no SVG library; tintColor replaces their black.
function tabIcon(source: ImageSourcePropType) {
  return function TabIcon({ color, size: side }: TabIconProps) {
    return (
      <Image
        source={source}
        style={{ width: side, height: side, tintColor: color }}
      />
    );
  };
}

// Made once, so a re-render of the layout does not remount the icons.
const ICONS = {
  needsYou: tabIcon(inboxIcon),
  runs: tabIcon(historyIcon),
  overseer: tabIcon(botIcon),
  review: tabIcon(gitMergeIcon),
  settings: tabIcon(settingsIcon),
};

export default function TabsLayout() {
  const c = useColours();
  // The Needs you count as the tab's badge, in amber: waiting on you.
  const open = useLive(countOpen, ['decisions.changed', 'inbox.changed']);
  const badge = (open.data ?? 0) > 0 ? open.data : undefined;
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
