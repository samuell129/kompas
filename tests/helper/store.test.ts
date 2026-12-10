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

test('members() follows the list pages to the end', async () => {
  const store = createStore(fakeKv({ pageSize: 2 }), key(1));
  for (let i = 1; i <= 5; i++) await store.addMember(`d${i}`, `M${i}`, i);
  expect((await store.members()).map((m) => m.driveId)).toEqual(['d1', 'd2', 'd3', 'd4', 'd5']);
});

test('a connect state is single-use with a 10 minute ttl', async () => {
  const kv = fakeKv();
  const store = createStore(kv, key(1));
  await store.putConnect('s1', 'D3');
  expect(kv.ttl.get('connect:s1')).toBe(600);
  expect(await store.takeConnect('s1')).toEqual({ drive: 'd3', origin: null });
  expect(await store.takeConnect('s1')).toBeNull();
});

test('a connect state keeps the origin that started it', async () => {
  const store = createStore(fakeKv(), key(1));
  await store.putConnect('s2', 'd3', 'http://localhost:8081');
  expect(await store.takeConnect('s2')).toEqual({ drive: 'd3', origin: 'http://localhost:8081' });
});

test('googleTokenState tells a missing approval from an unreadable one', async () => {
  const kv = fakeKv();
  const store = createStore(kv, key(1));
  expect(await store.googleTokenState('d1')).toBe('missing');
  await store.setGoogleToken('d1', 'refresh-1');
  expect(await store.googleTokenState('D1')).toEqual({ token: 'refresh-1' });
  kv.data.set('google:d1', 'garbage');
  expect(await store.googleTokenState('d1')).toBe('unreadable');
});
