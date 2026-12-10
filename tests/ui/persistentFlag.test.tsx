// On the phone a folded card stays folded after the app is closed: the flag is kept in expo-sqlite's
// kv-store (part of Expo Go), here a Map standing in for it.
import { act, renderHook } from '@testing-library/react-native';
import { usePersistentFlag } from '../../src/ui/usePersistentFlag';

const mockKv = new Map<string, string>();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (k: string) => mockKv.get(k) ?? null,
    setItemSync: (k: string, v: string) => void mockKv.set(k, v),
    removeItemSync: (k: string) => mockKv.delete(k),
  },
}));

test('a fold saved on the phone is read back after the app is opened again, and unfolding forgets it', async () => {
  mockKv.set('kompas.flag.fold.home.ongoing', '1'); // folded before the app was closed
  const { result } = await renderHook(() => usePersistentFlag('fold.home.ongoing'));
  expect(result.current[0]).toBe(true);
  await act(async () => result.current[1](false));
  expect(result.current[0]).toBe(false);
  expect(mockKv.has('kompas.flag.fold.home.ongoing')).toBe(false);
  await act(async () => result.current[1](true));
  expect(mockKv.get('kompas.flag.fold.home.ongoing')).toBe('1');
});
