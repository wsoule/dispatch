import type { ApiClient } from '@dispatch/client';
import * as Notifications from 'expo-notifications';

import { deleteKey, readKey, writeKey } from './link';
import type { Paired } from './macs';
import {
  baselineOf,
  diffSince,
  notificationFor,
  parseBaseline,
  wanted,
} from './notify';
import type { Prefs } from './prefs';

// Looking at the Mac for news and turning it into a notification: the one
// step both the open app (src/notifications.tsx) and the background check
// (src/background.ts) take. The rules are in src/notify.ts; this reads and
// writes the baseline and hands iOS the notification.

const baselineKey = (daemonId: string) => `dispatch.notify.${daemonId}`;

// Looks on one Mac run one after another, so the open app reacting to a burst
// of events and a background wake never diff against the same baseline twice.
let chain: Promise<unknown> = Promise.resolve();

/**
 * Fetches the Mac's open decisions and runs, notifies about whatever is new
 * since the last look (as Settings allows), and stores the new baseline.
 * Returns the number of open decisions, for the app icon's badge.
 */
export function checkForNews(
  mac: Paired,
  client: ApiClient,
  prefs: Prefs
): Promise<number> {
  const run = chain.then(async () => {
    const [decisions, runs] = await Promise.all([
      client.openDecisions().then((r) => r.items),
      client.fetchRuns(),
    ]);
    const key = baselineKey(mac.daemonId);
    const before = parseBaseline(await readKey(key));
    await writeKey(
      key,
      JSON.stringify(baselineOf(decisions, runs, new Date()))
    );
    const n = prefs.notifications;
    if (!n.enabled) return decisions.length;
    const note = notificationFor(
      wanted(diffSince(before, decisions, runs), n),
      mac.daemonName
    );
    if (note !== null)
      await Notifications.scheduleNotificationAsync({
        content: {
          title: note.title,
          body: note.body,
          sound: 'default',
          data: { url: note.url, daemonId: mac.daemonId },
        },
        trigger: null,
      });
    await Notifications.setBadgeCountAsync(decisions.length);
    return decisions.length;
  });
  chain = run.catch(() => undefined);
  return run;
}

/** Forgets what the phone last saw on a Mac, so the next look only seeds the
 *  baseline. Used when notifications are turned on after a while off, which
 *  would otherwise announce everything that happened in between. */
export function resetNews(daemonId: string): Promise<void> {
  return deleteKey(baselineKey(daemonId));
}
