import { createFeedCache } from '../../src/calendar/feedCache';

const URL1 = 'https://x.example/a.ics';

test('two gets at once fetch once', async () => {
  const fetchText = jest.fn(async () => 'T');
  const cache = createFeedCache(fetchText, () => 0);
  expect(await Promise.all([cache.get(URL1), cache.get(URL1)])).toEqual(['T', 'T']);
  expect(fetchText).toHaveBeenCalledTimes(1);
});

test('within 5 minutes the text is reused; after, it is fetched again', async () => {
  let now = 0;
  const fetchText = jest.fn(async () => `T${now}`);
  const cache = createFeedCache(fetchText, () => now);
  await cache.get(URL1);
  now = 5 * 60_000;
  expect(await cache.get(URL1)).toBe('T0');
  now = 5 * 60_000 + 1;
  expect(await cache.get(URL1)).toBe(`T${now}`);
  expect(fetchText).toHaveBeenCalledTimes(2);
});

test('a failure is not kept', async () => {
  const fetchText = jest.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce('T');
  const cache = createFeedCache(fetchText, () => 0);
  await expect(cache.get(URL1)).rejects.toThrow('down');
  expect(await cache.get(URL1)).toBe('T');
});

test('forget drops a text', async () => {
  const fetchText = jest.fn(async () => 'T');
  const cache = createFeedCache(fetchText, () => 0);
  await cache.get(URL1);
  cache.forget(URL1);
  await cache.get(URL1);
  expect(fetchText).toHaveBeenCalledTimes(2);
});
