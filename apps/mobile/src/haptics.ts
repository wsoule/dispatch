import * as Haptics from 'expo-haptics';

// The app's haptic feedback, behind the Settings switch. A module flag rather
// than a hook, so handlers deep in a screen buzz without threading settings
// through; src/settings.tsx sets it whenever the setting changes.

let enabled = true;

export function setHapticsEnabled(on: boolean): void {
  enabled = on;
}

/** A buzz for something that worked, or for something that did not. */
export function buzz(kind: 'success' | 'warning'): void {
  if (!enabled) return;
  void Haptics.notificationAsync(
    kind === 'success'
      ? Haptics.NotificationFeedbackType.Success
      : Haptics.NotificationFeedbackType.Warning
  );
}
