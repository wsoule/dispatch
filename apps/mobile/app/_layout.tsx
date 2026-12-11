import { Redirect, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';

// Defines the background check before iOS can ask for it (src/background.ts).
import '../src/background';
import { useAppFonts } from '../src/fonts';
import { NotificationWatcher } from '../src/notifications';
import { RemoteProvider, useRemote } from '../src/remote';
import { SettingsProvider, useSettings } from '../src/settings';
import { font, useColours } from '../src/theme';

function Gate() {
  const { loaded, paired } = useRemote();
  // Settings are read before the tabs mount, so the first frame is already
  // on the tab and in the appearance the person chose.
  const settings = useSettings();
  const segments = useSegments();
  const c = useColours();
  if (!loaded || !settings.loaded) {
    return (
      <View
        style={{ flex: 1, justifyContent: 'center', backgroundColor: c.bg }}
      >
        <ActivityIndicator />
      </View>
    );
  }
  // Nothing but pairing until this phone has a Mac.
  if (paired === null && segments[0] !== 'pair')
    return <Redirect href="/pair" />;
  return (
    <>
      {paired === null ? null : <NotificationWatcher />}
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: c.bg },
          headerStyle: { backgroundColor: c.bg },
          headerShadowVisible: false,
          headerTintColor: c.accentInk,
          headerTitleStyle: { color: c.text, fontFamily: font.semibold },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="pair"
          options={{ title: 'Pair with your Mac', presentation: 'modal' }}
        />
        <Stack.Screen name="run/[id]" options={{ title: 'Run' }} />
        <Stack.Screen name="board" options={{ title: 'Board' }} />
        <Stack.Screen name="tasks" options={{ title: 'Tasks' }} />
        <Stack.Screen name="task/[id]" options={{ title: 'Task' }} />
        <Stack.Screen name="milestones" options={{ title: 'Milestones' }} />
        <Stack.Screen name="milestone/[id]" options={{ title: 'Milestone' }} />
        <Stack.Screen name="docs" options={{ title: 'Docs' }} />
        <Stack.Screen name="doc/[ref]" options={{ title: 'Doc' }} />
        <Stack.Screen
          name="task/new"
          options={{ title: 'New task', presentation: 'modal' }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  // Hold the first frame until Geist is in, so text never reflows from the
  // system font. A failed load lets the app start on the system font.
  const fontsReady = useAppFonts();
  if (!fontsReady) return null;
  return (
    <SettingsProvider>
      <RemoteProvider>
        <StatusBar style="auto" />
        <Gate />
      </RemoteProvider>
    </SettingsProvider>
  );
}
