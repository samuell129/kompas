// Verse of the day (spec section 7), ported from obsidian_glass server/verse.js: bible.com's Czech
// verse-of-the-day page gives the reference, each verse's own page gives the text in the chosen
// translation. Kompas saves the result into the day file as: „text“ Reference
import type { Env } from './env';
import { json, type Ctx } from './http';

const decode = (s: string) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));

function meta(html: string, prop: string): string {
  const m =
    new RegExp(`<meta[^>]+property=["']${prop}["'][^>]+content=["']([^"']*)["']`, 'i').exec(html) ||
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+property=["']${prop}["']`, 'i').exec(html);
  return m ? decode(m[1]) : '';
}

const REF = /([1-3A-Z]{3})\.(\d+)\.(\d+)(?:-(\d+))?/g;

/**
 * The day's verse on bible.com's verse-of-the-day page. Since December 2026 it is only in the page's
 * data ("usfm":["PHP.4.4"], a range as a list or as ROM.8.38-39; the link on the page is the chapter's);
 * before, it was a link like /bible/509/JHN.14.27.CSP.
 */
function reference(page: string): { book: string; ch: string; v1: string; v2?: string } | null {
  const data = /usfm\\?"\s*:\s*(\[[^\]]*\]|\\?"[^"\\]*)/.exec(page)?.[1];
  const refs = data ? [...data.matchAll(REF)] : [];
  if (refs.length) {
    const [, book, ch, v1] = refs[0];
    const ends = refs.filter((r) => r[1] === book && r[2] === ch).map((r) => Number(r[4] ?? r[3]));
    const end = Math.max(...ends);
    return { book, ch, v1, v2: end > Number(v1) ? String(end) : undefined };
  }
  const m = /\/bible\/\d+\/([1-3A-Z]{3})\.(\d+)\.(\d+)(?:-(\d+))?\./.exec(page);
  return m ? { book: m[1], ch: m[2], v1: m[3], v2: m[4] } : null;
}

/** `get(url)` gives a page's text; it throws when bible.com does not answer. */
export async function verseOfTheDay(version: string, get: (url: string) => Promise<string>): Promise<{ verse: string; url: string }> {
  const v = String(version).replace(/\D/g, '') || '509';
  const found = reference(await get('https://www.bible.com/cs/verse-of-the-day'));
  if (!found) throw new Error('No verse reference found');
  const { book, ch, v1, v2 } = found;
  const last = v2 ? Math.min(+v2, +v1 + 5) : +v1; // at most six verses
  const texts: string[] = [];
  let ref = '';
  for (let n = +v1; n <= last; n++) {
    const html = await get(`https://www.bible.com/bible/${v}/${book}.${ch}.${n}`);
    const text = meta(html, 'og:description').trim();
    if (text) texts.push(text);
    if (!ref) ref = meta(html, 'og:title').trim();
  }
  if (!texts.length) throw new Error('No verse text found');
  // og:title looks like "Jan 14:27 (CSP) - Pokoj vám… - Bible App": keep the reference only
  ref = (/^(.+?\d+:\d+)/.exec(ref)?.[1] ?? `${book} ${ch}:${v1}`).trim();
  if (v2 && last > +v1) ref = ref.replace(new RegExp(`:${v1}$`), `:${v1}–${last}`);
  return { verse: `„${texts.join(' ')}“ ${ref}`, url: `https://www.bible.com/bible/${v}/${book}.${ch}.${v1}${v2 ? '-' + v2 : ''}` };
}

/** bible.com refuses clients that pose as a browser (403) and serves ones that say what they are. */
const pageGetter = (fetchFn: typeof fetch) => async (url: string) => {
  const res = await fetchFn(url, {
    headers: { 'User-Agent': 'Kompas/1.0 (personal notes app)', Accept: 'text/html', 'Accept-Language': 'cs' },
  });
  if (!res.ok) throw new Error(`bible.com answered ${res.status}`);
  return res.text();
};

/** GET /verse?version=509 */
export async function verseRoute(ctx: Ctx, _env: Env): Promise<Response | null> {
  if (ctx.url.pathname !== '/verse' || ctx.req.method !== 'GET') return null;
  try {
    return json(await verseOfTheDay(ctx.url.searchParams.get('version') ?? '509', pageGetter(ctx.fetch)), 200, ctx.origin);
  } catch (e) {
    return json({ error: 'verse', message: e instanceof Error ? e.message : String(e) }, 502, ctx.origin);
  }
}
