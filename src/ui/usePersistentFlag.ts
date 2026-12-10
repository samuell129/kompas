// A yes/no remembered on this device only (folded cards): localStorage on web, expo-sqlite's
// key-value store on the phone (deviceStorage). It is a view preference, so it never goes into the
// synced files.
import { useCallback, useState } from 'react';
import { deviceStorage } from './deviceStorage';

const PREFIX = 'kompas.flag.';

const read = (key: string): boolean => deviceStorage.get(PREFIX + key) === '1';
const write = (key: string, value: boolean) => deviceStorage.set(PREFIX + key, value ? '1' : null);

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
