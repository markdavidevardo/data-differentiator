const OLD_PREFIX = 'data_differentiator_';
const NEW_PREFIX = 'hopia_';

/**
 * The app used to store everything under another name. Copies that data to the current
 * keys once, then removes the old ones. Nothing already saved under the new name is replaced.
 */
export function migrateStoredData(storage: Storage = localStorage) {
  try {
    const old: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(OLD_PREFIX)) old.push(key);
    }
    for (const key of old) {
      const next = NEW_PREFIX + key.slice(OLD_PREFIX.length);
      const value = storage.getItem(key);
      if (storage.getItem(next) === null && value !== null) storage.setItem(next, value);
      storage.removeItem(key);
    }
  } catch (error) {
    console.error('Could not move saved data', error);
  }
}
