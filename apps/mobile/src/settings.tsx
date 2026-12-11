import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Appearance } from 'react-native';

import { setHapticsEnabled } from './haptics';
import { readKey, writeKey } from './link';
import { DEFAULT_PREFS, parsePrefs, type Prefs } from './prefs';

// The person's settings (src/prefs.ts), read from the keychain at launch and
// written back on every change. Applying a setting happens here too: the
// colour scheme override and the haptics switch. Notifications read the
// settings where they act (src/notifications.tsx, src/background.ts).

const PREFS_KEY = 'dispatch.prefs.v1';

interface SettingsValue {
  /** False until the stored settings have been read. */
  loaded: boolean;
  prefs: Prefs;
  /** Applies a change to the current settings and stores the result. */
  update(change: (prefs: Prefs) => Prefs): void;
}

const SettingsContext = createContext<SettingsValue | null>(null);

/** Reads the stored settings, for code outside React (the background task). */
export async function readPrefs(): Promise<Prefs> {
  return parsePrefs(await readKey(PREFS_KEY));
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  useEffect(() => {
    void readPrefs()
      .then(setPrefs)
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    setHapticsEnabled(prefs.haptics);
    Appearance.setColorScheme(
      prefs.appearance === 'system' ? 'unspecified' : prefs.appearance
    );
  }, [prefs.haptics, prefs.appearance]);

  const update = useCallback((change: (prefs: Prefs) => Prefs) => {
    const next = change(prefsRef.current);
    prefsRef.current = next;
    setPrefs(next);
    void writeKey(PREFS_KEY, JSON.stringify(next));
  }, []);

  const value = useMemo(
    () => ({ loaded, prefs, update }),
    [loaded, prefs, update]
  );
  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext);
  if (value === null) throw new Error('useSettings outside SettingsProvider');
  return value;
}
