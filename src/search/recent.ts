// What was last opened from search (newest first), shown when nothing is typed. Kept per device:
// in the browser's storage on the web, for this run only on the phone.
const KEY = 'kompas.search.recent';
const MAX = 6;

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

let keys: string[] | null = null;

export function recentKeys(): string[] {
  if (keys === null) {
    try {
      const raw = storage()?.getItem(KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      keys = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, MAX) : [];
    } catch {
      keys = [];
    }
  }
  return keys;
}

export function rememberOpened(key: string) {
  keys = [key, ...recentKeys().filter((k) => k !== key)].slice(0, MAX);
  try {
    storage()?.setItem(KEY, JSON.stringify(keys));
  } catch {
    // Storage full or blocked: the list still holds for this run.
  }
}

export function clearRecent() {
  keys = [];
  try {
    storage()?.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}
