// The person's settings on this phone, as the Settings tab edits them. Pure:
// the defaults and the reading of what was stored are tested without a
// keychain. src/settings.tsx keeps them.

export type Appearance = 'system' | 'light' | 'dark';

/** Which kinds of notification the person wants (src/notify.ts). */
export interface NotifyPrefs {
  decisions: boolean;
  failed: boolean;
  review: boolean;
}

export interface Prefs {
  notifications: NotifyPrefs & {
    /** The master switch. Off means no notification of any kind. */
    enabled: boolean;
    /** Show a banner while the app is open, too. */
    whileOpen: boolean;
    /** Let iOS wake the app now and then to check while it is closed. */
    background: boolean;
  };
  haptics: boolean;
  appearance: Appearance;
}

/** Notifications start off: iOS asks for permission when the person turns
 *  them on, not on first launch, so the prompt comes with its reason. */
export const DEFAULT_PREFS: Prefs = {
  notifications: {
    enabled: false,
    decisions: true,
    failed: true,
    review: true,
    whileOpen: false,
    background: true,
  },
  haptics: true,
  appearance: 'system',
};

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

/** The stored settings, each field falling back to its default when missing
 *  or of the wrong type, so a newer build reads an older one's settings. */
export function parsePrefs(text: string | null): Prefs {
  if (text === null) return DEFAULT_PREFS;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return DEFAULT_PREFS;
  }
  if (typeof value !== 'object' || value === null) return DEFAULT_PREFS;
  const v = value as Record<string, unknown>;
  const n = (
    typeof v.notifications === 'object' && v.notifications !== null
      ? v.notifications
      : {}
  ) as Record<string, unknown>;
  const d = DEFAULT_PREFS.notifications;
  return {
    notifications: {
      enabled: bool(n.enabled, d.enabled),
      decisions: bool(n.decisions, d.decisions),
      failed: bool(n.failed, d.failed),
      review: bool(n.review, d.review),
      whileOpen: bool(n.whileOpen, d.whileOpen),
      background: bool(n.background, d.background),
    },
    haptics: bool(v.haptics, DEFAULT_PREFS.haptics),
    appearance:
      v.appearance === 'light' || v.appearance === 'dark'
        ? v.appearance
        : 'system',
  };
}
