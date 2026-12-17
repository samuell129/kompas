/** @jest-environment node */
import { createHandler } from '../../helper/src/index';
import { verseOfTheDay, verseRoute } from '../../helper/src/verse';
import { fakeFetch, graph } from './fakeFetch';
import { fakeKv, TEST_TOKEN_KEY } from './fakeKv';

const page = (title: string, text: string) =>
  `<html><head><meta property="og:title" content="${title}" /><meta property="og:description" content="${text}" /></head></html>`;

function pages(map: Record<string, string>) {
  const asked: string[] = [];
  const get = async (url: string) => {
    asked.push(url);
    if (!(url in map)) throw new Error('unexpected ' + url);
    return map[url];
  };
  return { get, asked };
}

test('reads the reference from the verse-of-the-day page and the text from the verse page', async () => {
  const { get } = pages({
    'https://www.bible.com/cs/verse-of-the-day': '<a href="/bible/509/JHN.14.27.CSP">Jan 14:27</a>',
    'https://www.bible.com/bible/509/JHN.14.27': page('Jan 14:27 (CSP) - Pokoj vám - Bible App', 'Pokoj vám zanechávám&#8230;'),
  });
  expect(await verseOfTheDay('509', get)).toEqual({
    verse: '„Pokoj vám zanechávám…“ Jan 14:27',
    url: 'https://www.bible.com/bible/509/JHN.14.27',
  });
});

test('a range reads each verse, at most six, and writes the range', async () => {
  const { get, asked } = pages({
    'https://www.bible.com/cs/verse-of-the-day': '<a href="/bible/509/ROM.8.38-39.CSP">',
    'https://www.bible.com/bible/509/ROM.8.38': page('Řím 8:38 (CSP) - x - Bible App', 'Jsem si jist,'),
    'https://www.bible.com/bible/509/ROM.8.39': page('Řím 8:39 (CSP) - x - Bible App', 'že nás nic neodloučí.'),
  });
  expect(await verseOfTheDay('509', get)).toEqual({
    verse: '„Jsem si jist, že nás nic neodloučí.“ Řím 8:38–39',
    url: 'https://www.bible.com/bible/509/ROM.8.38-39',
  });
  expect(asked).toHaveLength(3);

  const long = pages({ 'https://www.bible.com/cs/verse-of-the-day': '<a href="/bible/509/PSA.23.1-20.CSP">' });
  await verseOfTheDay(
    '509',
    async (url) => (
      long.asked.push(url),
      url.includes('verse-of-the-day') ? '<a href="/bible/509/PSA.23.1-20.CSP">' : page('Žalm 23:1 (CSP)', 't')
    ),
  );
  expect(long.asked.filter((u) => u.includes('PSA.23.'))).toHaveLength(6);
});

// bible.com's page since December 2026: a chapter link and the verse only in the page's data.
const todayPage = (usfm: string) =>
  `<a href="/bible/15/PHP.4.BIBLE21">Filipským 4</a><script>self.__next_f.push([1,"{\\"usfm\\":${usfm}}"])</script>`;

test("reads the verse from the page's data, not the chapter link", async () => {
  const { get, asked } = pages({
    'https://www.bible.com/cs/verse-of-the-day': todayPage('[\\"PHP.4.4\\"]'),
    'https://www.bible.com/bible/509/PHP.4.4': page('Filipským 4:4 (CSP) - Radujte se - Bible App', 'Radujte se v Pánu vždycky'),
  });
  expect(await verseOfTheDay('509', get)).toEqual({
    verse: '„Radujte se v Pánu vždycky“ Filipským 4:4',
    url: 'https://www.bible.com/bible/509/PHP.4.4',
  });
  expect(asked).toHaveLength(2);
});

test('a range in the data, as a list or as 38-39, reads each verse', async () => {
  for (const usfm of ['[\\"ROM.8.38\\",\\"ROM.8.39\\"]', '[\\"ROM.8.38-39\\"]']) {
    const { get } = pages({
      'https://www.bible.com/cs/verse-of-the-day': todayPage(usfm),
      'https://www.bible.com/bible/509/ROM.8.38': page('Řím 8:38 (CSP) - x - Bible App', 'Jsem si jist,'),
      'https://www.bible.com/bible/509/ROM.8.39': page('Řím 8:39 (CSP) - x - Bible App', 'že nás nic neodloučí.'),
    });
    expect((await verseOfTheDay('509', get)).verse).toBe('„Jsem si jist, že nás nic neodloučí.“ Řím 8:38–39');
  }
});

test('a non-digit version falls back to 509', async () => {
  const { get, asked } = pages({
    'https://www.bible.com/cs/verse-of-the-day': '<a href="/bible/509/JHN.3.16.CSP">',
    'https://www.bible.com/bible/509/JHN.3.16': page('Jan 3:16 (CSP)', 'Neboť tak Bůh miloval svět'),
  });
  await verseOfTheDay('abc', get);
  expect(asked[1]).toBe('https://www.bible.com/bible/509/JHN.3.16');
});

test('GET /verse: requests say who they are, and the owner gets the verse', async () => {
  const f = fakeFetch(graph, (url) => {
    if (url === 'https://www.bible.com/cs/verse-of-the-day') return { body: '<a href="/bible/15/JHN.3.16.B21">' };
    if (url === 'https://www.bible.com/bible/15/JHN.3.16') return { body: page('Jan 3:16 (B21)', 'Bůh tak miloval svět') };
    return undefined;
  });
  const handler = createHandler({ fetch: f, now: () => 0, routes: [verseRoute] });
  const res = await handler(new Request('https://h.example/verse?version=15', { headers: { Authorization: 'Bearer good-D1' } }), {
    OWNER_DRIVE_ID: 'd1',
    KOMPAS: fakeKv(),
    TOKEN_KEY: TEST_TOKEN_KEY,
  });
  expect(await res.json()).toEqual({ verse: '„Bůh tak miloval svět“ Jan 3:16', url: 'https://www.bible.com/bible/15/JHN.3.16' });
  const bible = f.calls.filter((c) => c.url.includes('bible.com'));
  expect(bible.every((c) => c.headers['user-agent'] === 'Kompas/1.0 (personal notes app)')).toBe(true);
});

test('GET /verse when bible.com fails → 502 verse', async () => {
  const f = fakeFetch(graph, (url) => (url.includes('bible.com') ? { status: 403, body: 'no' } : undefined));
  const handler = createHandler({ fetch: f, now: () => 0, routes: [verseRoute] });
  const res = await handler(new Request('https://h.example/verse', { headers: { Authorization: 'Bearer good-D1' } }), {
    OWNER_DRIVE_ID: 'd1',
    KOMPAS: fakeKv(),
    TOKEN_KEY: TEST_TOKEN_KEY,
  });
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'verse', message: 'bible.com answered 403' });
});
