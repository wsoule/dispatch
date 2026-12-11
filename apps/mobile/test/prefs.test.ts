import { describe, expect, test } from 'bun:test';

import { DEFAULT_PREFS, parsePrefs } from '../src/prefs';

describe('stored settings', () => {
  test('notifications start off, so iOS asks only when turned on', () => {
    expect(parsePrefs(null).notifications.enabled).toBe(false);
  });

  test('read back what was written', () => {
    const prefs = {
      ...DEFAULT_PREFS,
      notifications: {
        ...DEFAULT_PREFS.notifications,
        enabled: true,
        review: false,
      },
      haptics: false,
      appearance: 'dark' as const,
      startTab: 'overseer' as const,
      showArchived: true,
    };
    expect(parsePrefs(JSON.stringify(prefs))).toEqual(prefs);
  });

  test('fill in what an older build did not store', () => {
    const prefs = parsePrefs('{"notifications":{"enabled":true}}');
    expect(prefs.notifications.enabled).toBe(true);
    expect(prefs.notifications.decisions).toBe(true);
    expect(prefs.appearance).toBe('system');
    expect(prefs.startTab).toBe('index');
    expect(prefs.showArchived).toBe(false);
  });

  test('ignore values of the wrong type, and unreadable text', () => {
    expect(
      parsePrefs(
        '{"haptics":"no","appearance":"sepia","startTab":"pair","showArchived":1}'
      )
    ).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('not json')).toEqual(DEFAULT_PREFS);
  });
});
