import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formatPlain, formatValue } from './matcher';
import { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, type AppSettings } from './settings';

interface SettingsContextValue {
  settings: AppSettings;
  updateSettings: (changes: Partial<AppSettings>) => void;
}

export const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  updateSettings: () => {},
});

export const useSettings = () => useContext(SettingsContext);

/** Holds the settings for the whole app and saves every change. Used once, in App. */
export function useSettingsState(): SettingsContextValue {
  const [settings, setSettings] = useState(loadSettings);
  const updateSettings = useCallback((changes: Partial<AppSettings>) => setSettings(current => ({ ...current, ...changes })), []);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (error) {
      console.error('Settings save failed', error);
    }
  }, [settings]);

  return useMemo(() => ({ settings, updateSettings }), [settings, updateSettings]);
}

/** Number formatters that follow the thousands separator setting. */
export function useNumberFormat() {
  const { thousandsSeparator } = useSettings().settings;
  return useMemo(
    () => ({
      /** Always two decimals, for totals and differences. */
      value: (amount: number, decimals = 2) => formatValue(amount, { grouping: thousandsSeparator, decimals }),
      /** Keeps the number's own decimals, for cells the user edits. */
      plain: (amount: number) => formatPlain(amount, thousandsSeparator),
    }),
    [thousandsSeparator]
  );
}
