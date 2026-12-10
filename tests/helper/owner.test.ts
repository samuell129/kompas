/** @jest-environment node */
import { createOwnerCheck } from '../../helper/src/owner';
import { fakeFetch, graph } from './fakeFetch';

const env = { OWNER_DRIVE_ID: 'D1' };

test("the owner's token passes", async () => {
  const check = createOwnerCheck(fakeFetch(graph), () => 0);
  expect(await check('good-D1', env)).toBe('owner');
});

test('another account is refused', async () => {
  const check = createOwnerCheck(fakeFetch(graph), () => 0);
  expect(await check('good-D2', env)).toBe('not-owner');
});

test('Graph answering 401 means a bad token', async () => {
  const check = createOwnerCheck(fakeFetch(graph), () => 0);
  expect(await check('expired', env)).toBe('bad-token');
});

test('without OWNER_DRIVE_ID nothing passes', async () => {
  const check = createOwnerCheck(fakeFetch(graph), () => 0);
  expect(await check('good-D1', {})).toBe('not-set-up');
});

test('a checked token is not checked again for 10 minutes', async () => {
  let now = 1_000;
  const f = fakeFetch(graph);
  const check = createOwnerCheck(f, () => now);
  await check('good-D1', env);
  await check('good-D1', env);
  expect(f.calls).toHaveLength(1);
  now += 10 * 60_000 + 1;
  await check('good-D1', env);
  expect(f.calls).toHaveLength(2);
});

test('Graph failing (503) is not a bad token', async () => {
  const check = createOwnerCheck(fakeFetch(graph), () => 0);
  expect(await check('graph-down', env)).toBe('graph-down');
});
