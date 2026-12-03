import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

import { clientFor, connectionFor, readMacs } from './link';
import { activeMac } from './macs';
import { checkForNews } from './news';
import { readPrefs } from './settings';

// The check iOS runs now and then while the app is closed. With no push yet
// (that needs a paid Apple developer account for APNs), this is how a
// question from an agent reaches a phone in someone's pocket: iOS wakes the
// app, it connects to the Mac through the relay exactly as the open app does,
// looks for news, and posts a local notification.
//
// iOS decides when this runs: at least 15 minutes apart, more often for apps
// used often, and not at all in Low Power Mode or after the person swipes the
// app away. It is a safety net, not a live feed.

const TASK = 'dispatch.check-mac';
/** iOS gives a background task about 30 seconds; leave room to post. */
const REQUEST_TIMEOUT_MS = 20_000;

// Must run when the bundle loads, before iOS asks for the task:
// app/_layout.tsx imports this module for that.
TaskManager.defineTask(TASK, async () => {
  try {
    const prefs = await readPrefs();
    if (!prefs.notifications.enabled || !prefs.notifications.background)
      return BackgroundTask.BackgroundTaskResult.Success;
    const mac = activeMac(await readMacs());
    if (mac === null) return BackgroundTask.BackgroundTaskResult.Success;
    const connection = connectionFor(mac, {
      requestTimeoutMs: REQUEST_TIMEOUT_MS,
    });
    connection.start();
    try {
      await checkForNews(mac, clientFor(connection), prefs);
    } finally {
      connection.stop();
    }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    // The Mac was asleep or the phone offline: try again next time.
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Asks iOS for the background check, or withdraws the ask. */
export async function setBackgroundCheck(on: boolean): Promise<void> {
  const registered = await TaskManager.isTaskRegisteredAsync(TASK);
  if (on && !registered)
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
  else if (!on && registered) await BackgroundTask.unregisterTaskAsync(TASK);
}

/** Whether iOS lets this app run in the background at all (off in Low Power
 *  Mode, or when Background App Refresh is off for Dispatch). */
export async function backgroundAvailable(): Promise<boolean> {
  return (
    (await BackgroundTask.getStatusAsync()) ===
    BackgroundTask.BackgroundTaskStatus.Available
  );
}
