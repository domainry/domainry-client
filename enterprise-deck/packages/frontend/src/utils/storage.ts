/**
 * Low-level localStorage wrapper.
 * Do NOT add business logic here - keep it as pure storage utilities only.
 */
import debug from 'debug';

const log = debug('verdent:storage');

export function safeGetStorage<T>(key: string, defaultValue: T): T {
  try {
    const stored = localStorage.getItem(key);
    if (stored === null) {
      return defaultValue;
    }
    return JSON.parse(stored);
  } catch {
    log('Failed to get storage', key, defaultValue);
    return defaultValue;
  }
}

export function safeSetStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    log('Failed to set storage', key, value);
  }
}

export function safeRemoveStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    log('Failed to remove storage', key);
  }
}
