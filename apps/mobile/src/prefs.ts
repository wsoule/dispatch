// The person's settings on this phone, as the Settings tab edits them. Pure:
// the defaults and the reading of what was stored are tested without a
// keychain. src/settings.tsx keeps them.

export type Appearance = 'system' | 'light' | 'dark';

/** The tabs the app can open on, by route name under app/(tabs). */
export type StartTab = 'index' | 'runs' | 'overseer' | 'review';

const START_TABS: readonly StartTab[] = ['index', 'runs', 'overseer', 'review'];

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
  /** The tab a launch opens on, unless a notification opened something. */
  startTab: StartTab;
  /** List archived runs on the Runs tab too, rather than hiding them. */
  showArchived: boolean;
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
  startTab: 'index',
  showArchived: false,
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
    startTab: START_TABS.includes(v.startTab as StartTab)
      ? (v.startTab as StartTab)
      : DEFAULT_PREFS.startTab,
    showArchived: bool(v.showArchived, DEFAULT_PREFS.showArchived),
  };
}
