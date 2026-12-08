// A yes/no remembered on this device only (folded cards). localStorage on web, memory elsewhere:
// it is a view preference, so it never goes into the synced files.
import { useCallback, useState } from 'react';
import { Platform } from 'react-native';

const memory = new Map<string, boolean>();
const PREFIX = 'kompas.flag.';

const onWeb = () => Platform.OS === 'web' && typeof localStorage !== 'undefined';

function read(key: string): boolean {
  if (onWeb()) return localStorage.getItem(PREFIX + key) === '1';
  return memory.get(key) ?? false;
}

function write(key: string, value: boolean) {
  if (!onWeb()) memory.set(key, value);
  else if (value) localStorage.setItem(PREFIX + key, '1');
  else localStorage.removeItem(PREFIX + key);
}

export function usePersistentFlag(key: string): [boolean, (value: boolean) => void] {
  const [value, setValue] = useState(() => read(key));
  const set = useCallback(
    (next: boolean) => {
      write(key, next);
      setValue(next);
    },
    [key],
  );
  return [value, set];
}
