export const SETTINGS_KEY = 'data_differentiator_settings';

export interface AppSettings {
  /** Hide entries with zero or empty values from "All Entries" on the Dashboard. */
  hideZeroEntries: boolean;
  /** Show 1234567 as 1,234,567. Decimals are never touched. */
  thousandsSeparator: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = {
  hideZeroEntries: false,
  thousandsSeparator: true,
};

/** Reads stored settings or a backup file; anything missing or invalid falls back to the default. */
export function parseSettings(value: unknown): AppSettings {
  const raw = value && typeof value === 'object' ? (value as Partial<Record<keyof AppSettings, unknown>>) : {};
  const flag = (key: keyof AppSettings) => (typeof raw[key] === 'boolean' ? raw[key] : DEFAULT_SETTINGS[key]) as boolean;
  return { hideZeroEntries: flag('hideZeroEntries'), thousandsSeparator: flag('thousandsSeparator') };
}

export function loadSettings(): AppSettings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null'));
  } catch {
    return DEFAULT_SETTINGS;
  }
}
