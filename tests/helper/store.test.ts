/** @jest-environment node */
import { createStore, normalizeDrive } from '../../helper/src/store';
import { fakeKv } from './fakeKv';

const key = (fill: number) => btoa(String.fromCharCode(...new Uint8Array(32).fill(fill)));

test('normalizeDrive trims and lower-cases', () => {
  expect(normalizeDrive(' AbC12 ')).toBe('abc12');
});

test('a Google token round-trips and is stored encrypted', async () => {
  const kv = fakeKv();
  const store = createStore(kv, key(1));
  await store.setGoogleToken('D1', 'refresh-1');
  expect(await store.googleToken('d1')).toBe('refresh-1');
  expect(kv.data.get('google:d1')).not.toContain('refresh-1');
});

test('the same token encrypts differently each time', async () => {
  const kv = fakeKv();
  const store = createStore(kv, key(1));
  await store.setGoogleToken('d1', 'refresh-1');
  const first = kv.data.get('google:d1');
  await store.setGoogleToken('d1', 'refresh-1');
  expect(kv.data.get('google:d1')).not.toBe(first);
});

test('a wrong key or garbage reads as null', async () => {
  const kv = fakeKv();
  await createStore(kv, key(1)).setGoogleToken('d1', 'refresh-1');
  expect(await createStore(kv, key(2)).googleToken('d1')).toBeNull();
  kv.data.set('google:d1', 'garbage');
  expect(await createStore(kv, key(1)).googleToken('d1')).toBeNull();
});

test('members are stored and listed', async () => {
  const store = createStore(fakeKv(), key(1));
  await store.addMember('D2', 'Eva', 5);
  expect(await store.member('d2')).toEqual({ name: 'Eva', addedAt: 5 });
  expect(await store.members()).toEqual([{ driveId: 'd2', name: 'Eva', addedAt: 5 }]);
  await store.removeMember('d2');
  expect(await store.member('d2')).toBeNull();
});

test('a connect state is single-use with a 10 minute ttl', async () => {
  const kv = fakeKv();
  const store = createStore(kv, key(1));
  await store.putConnect('s1', 'D3');
  expect(kv.ttl.get('connect:s1')).toBe(600);
  expect(await store.takeConnect('s1')).toBe('d3');
  expect(await store.takeConnect('s1')).toBeNull();
});
