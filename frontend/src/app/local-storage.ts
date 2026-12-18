import type { Storage } from 'redux-persist';

/**
 * Promise-based localStorage adapter for redux-persist. Avoids the package's CommonJS storage
 * module, which bundlers resolve inconsistently, and tolerates storage being unavailable.
 */
export const localStorageAdapter: Storage = {
  getItem: async (key: string) => {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string) => {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Quota exceeded or private mode: progress just won't survive a refresh.
    }
  },
  removeItem: async (key: string) => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore: nothing to clean up.
    }
  },
};
