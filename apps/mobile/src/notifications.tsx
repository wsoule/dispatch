import * as Notifications from 'expo-notifications';
import { type Href, router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { setBackgroundCheck } from './background';
import { checkForNews } from './news';
import { useRemote } from './remote';
import { useSettings } from './settings';

// Notifications while the app is running, and what a tap on one opens.
//
// While the app is open or was just sent to the background, the daemon's
// event stream says when decisions or runs change; the watcher then looks for
// news (src/news.ts). While it is closed, the background check
// (src/background.ts) does the same now and then. Every notification is
// local: nothing goes through Apple's push service yet.

// Whether a banner shows while the app is in front. Read by iOS's handler on
// every notification, so a module flag the watcher keeps current.
let showWhileOpen = false;

Notifications.setNotificationHandler({
  handleNotification: (notification) => {
    const test = notification.request.content.data?.test === true;
    const show = showWhileOpen || test;
    return Promise.resolve({
      shouldShowBanner: show,
      shouldShowList: true,
      shouldPlaySound: show,
      shouldSetBadge: true,
    });
  },
});

/** Where iOS stands on this app's notifications. */
export type Permission = 'granted' | 'denied' | 'undetermined';

async function readPermission(): Promise<Permission> {
  const p = await Notifications.getPermissionsAsync();
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

/** Asks iOS to allow notifications; resolves with the answer. Once the person
 *  has said no, iOS will not ask again and only its Settings app can change
 *  it. */
export async function askPermission(): Promise<Permission> {
  const p = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: true, allowSound: true },
  });
  if (p.granted) return 'granted';
  return p.canAskAgain ? 'undetermined' : 'denied';
}

/** The current permission, read again whenever the app comes to the front
 *  (the person may have changed it in iOS Settings meanwhile). */
export function usePermission(): [Permission | null, () => Promise<void>] {
  const [permission, setPermission] = useState<Permission | null>(null);
  const refresh = useCallback(async () => {
    setPermission(await readPermission());
  }, []);
  useEffect(() => {
    void refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);
  return [permission, refresh];
}

/** Posts a sample notification, shown even while the app is open. */
export async function sendTestNotification(macName: string): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Allow Bash?',
      body: `Waiting on you · ${macName} (a test)`,
      sound: 'default',
      data: { url: '/settings', test: true },
    },
    trigger: null,
  });
}

/** How long to let a burst of daemon events settle before looking. */
const SETTLE_MS = 1000;

/**
 * Renders nothing. Keeps notifications in step with the Mac while the app
 * runs, keeps the background check registered as Settings says, and opens
 * what a tapped notification points at.
 */
export function NotificationWatcher() {
  const { client, status, paired, subscribe, switchTo } = useRemote();
  const { prefs, loaded } = useSettings();
  const n = prefs.notifications;
  showWhileOpen = n.whileOpen;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  // The background check exists only while notifications want it.
  const wantBackground = loaded && n.enabled && n.background;
  useEffect(() => {
    if (!loaded) return;
    void setBackgroundCheck(wantBackground).catch(() => undefined);
  }, [loaded, wantBackground]);

  useEffect(() => {
    if (loaded && !n.enabled)
      void Notifications.setBadgeCountAsync(0).catch(() => undefined);
  }, [loaded, n.enabled]);

  const ready = status.kind === 'ready';
  const look = useCallback(() => {
    if (!ready || client === null || paired === null) return;
    if (!prefsRef.current.notifications.enabled) return;
    void checkForNews(paired, client, prefsRef.current).catch(() => undefined);
  }, [ready, client, paired]);

  // Catch up on connecting: what changed while the link was down.
  useEffect(() => {
    if (loaded) look();
  }, [loaded, look, n.enabled]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = subscribe((event) => {
      if (
        event.type !== 'decisions.changed' &&
        event.type !== 'inbox.changed' &&
        event.type !== 'run.changed'
      )
        return;
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        look();
      }, SETTLE_MS);
    });
    return () => {
      off();
      if (timer !== null) clearTimeout(timer);
    };
  }, [subscribe, look]);

  // A tap opens what the notification was about, on the Mac it came from.
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  const activeId = paired?.daemonId ?? null;
  useEffect(() => {
    if (response === undefined || response === null) return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const data = response.notification.request.content.data ?? {};
    const url = typeof data.url === 'string' ? data.url : '/';
    const daemonId = typeof data.daemonId === 'string' ? data.daemonId : null;
    void (async () => {
      if (daemonId !== null && daemonId !== activeId) await switchTo(daemonId);
      router.push(url as Href);
    })();
  }, [response, activeId, switchTo]);

  return null;
}
