import {
  bibleWeek,
  isChurchEvent,
  lyricParts,
  nextDated,
  planTotal,
  readingMinutes,
  reflectionOfDay,
  segments,
  songMatches,
  songSequence,
  toSong,
  toSetlist,
  toLesson,
  toKdEvent,
  toReflection,
} from '../../src/god/godModel';
import type { IndexEntry } from '../../src/data/fileIndex';

const entry = (folder: string, fields: Record<string, unknown>, body = ''): IndexEntry => ({
  localId: String(fields.id),
  path: `${folder}/${String(fields.id)}.md`,
  folder,
  type: String(fields.type ?? 'note'),
  fields,
  body,
});

test('a song reads its facts, and favourite and key are optional', () => {
  const s = toSong(entry('god/songs', { id: 's1', name: 'Bůh je láska', key: 'G', favourite: true, themes: ['láska'], order: 'V1, REF' }));
  expect(s).toMatchObject({ id: 's1', name: 'Bůh je láska', key: 'G', favourite: true, themes: ['láska'], order: 'V1, REF' });
  const bare = toSong(entry('god/songs', { id: 's2' }));
  expect(bare).toMatchObject({ name: 'Untitled song', favourite: false, themes: [] });
  expect(bare.key).toBeUndefined();
});

test('song search ignores accents and case, and looks at name, author and themes', () => {
  const s = toSong(entry('god/songs', { id: 's1', name: 'Bůh je láska', author: 'Petr Ďurica', themes: ['milost'] }));
  expect(songMatches(s, 'buh')).toBe(true);
  expect(songMatches(s, 'DURICA')).toBe(true);
  expect(songMatches(s, 'milost láska')).toBe(true);
  expect(songMatches(s, 'pastýř')).toBe(false);
  expect(songMatches(s, '  ')).toBe(true);
});

test('lyrics split into parts at "## " headings; text before the first heading is its own part', () => {
  const parts = lyricParts('intro line\n\n## V1\n[G]Bůh je [D]láska\nv něm je život\n\n## REF\nChválím tě');
  expect(parts.map((p) => p.label)).toEqual(['', 'V1', 'REF']);
  expect(parts[1].lines).toEqual(['[G]Bůh je [D]láska', 'v něm je život']);
});

test('a line splits into chord-over-text segments', () => {
  expect(segments('[G]Bůh je [D]láska')).toEqual([
    { chord: 'G', text: 'Bůh je ' },
    { chord: 'D', text: 'láska' },
  ]);
  expect(segments('bez akordů')).toEqual([{ chord: '', text: 'bez akordů' }]);
  expect(segments('Hle [Em]')).toEqual([
    { chord: '', text: 'Hle ' },
    { chord: 'Em', text: '' },
  ]);
});

test('the order repeats parts by label; unknown labels are skipped; no order means body order', () => {
  const parts = lyricParts('## V1\na\n## REF\nb\n## V2\nc');
  expect(songSequence(parts, 'V1, REF, V2, REF').map((p) => p.label)).toEqual(['V1', 'REF', 'V2', 'REF']);
  expect(songSequence(parts, 'v1, BR, ref').map((p) => p.label)).toEqual(['V1', 'REF']);
  expect(songSequence(parts, '').map((p) => p.label)).toEqual(['V1', 'REF', 'V2']);
});

test('a reflection reads its kind (devotional by default) and read date', () => {
  expect(
    toReflection(entry('god/reflections', { id: 'r1', name: 'Kdo chce být první', kind: 'sermon', readOn: '2026-12-01' })),
  ).toMatchObject({
    kind: 'sermon',
    readOn: '2026-12-01',
  });
  expect(toReflection(entry('god/reflections', { id: 'r2', kind: 'other' })).kind).toBe('devotional');
});

test('the reflection of the day stays all day and moves on the next day', () => {
  const list = ['a', 'b', 'c'];
  const today = reflectionOfDay(list, '2026-12-17');
  expect(reflectionOfDay(list, '2026-12-17')).toBe(today);
  expect(reflectionOfDay(list, '2026-12-18')).not.toBe(today);
  expect(reflectionOfDay([], '2026-12-17')).toBeUndefined();
});

test('reading time is words / 200, at least a minute', () => {
  expect(readingMinutes('')).toBe(1);
  expect(readingMinutes(Array(450).fill('slovo').join(' '))).toBe(3);
});

test('Bible reading: the week from Monday and a streak that may start yesterday', () => {
  const byKey = new Map<string, Record<string, unknown>>([
    ['2026-12-14', { 'habit-bible': true }],
    ['2026-12-15', { 'habit-bible': true }],
    ['2026-12-16', { 'habit-bible': true }],
    ['2026-12-13', { 'habit-bible': true }],
  ]);
  const w = bibleWeek(byKey, '2026-12-17');
  expect(w.days.map((d) => d.done)).toEqual([true, true, true, false, false, false, false]);
  expect(w.days[0].key).toBe('2026-12-14');
  expect(w.streak).toBe(4);
});

test('church events are found by words, ignoring accents and case', () => {
  const words = ['bohoslužba', 'chvály', 'školka'];
  expect(isChurchEvent('Bohosluzba se chválami', words)).toBe(true);
  expect(isChurchEvent('Sobotní ŠKOLKA', words)).toBe(true);
  expect(isChurchEvent('Zubař', words)).toBe(false);
});

test('a setlist keeps its songs in order and drops broken rows', () => {
  const s = toSetlist(
    entry('god/setlists', {
      id: 'l1',
      name: 'Sobota',
      date: '2026-12-20',
      songs: [{ song: 's1', key: 'A' }, 'junk', { song: 's2', singer: 'Jana' }],
    }),
  );
  expect(s.songs).toEqual([
    { song: 's1', key: 'A' },
    { song: 's2', singer: 'Jana' },
  ]);
});

test('a lesson plan totals its minutes, ranges giving a range', () => {
  const l = toLesson(
    entry('god/lessons', {
      id: 'k1',
      name: 'Daniel',
      date: '2026-12-20',
      plan: [
        { step: 'Úvod', minutes: '5' },
        { step: 'Hra', minutes: '10-15' },
      ],
    }),
  );
  expect(l.plan).toHaveLength(2);
  expect(planTotal(l.plan)).toBe('15–20 min');
  expect(planTotal([{ step: 'a', minutes: '5' }])).toBe('5 min');
  expect(planTotal([])).toBe('');
});

test('a KD event reads its dates and teams', () => {
  const k = toKdEvent(
    entry('god/kd', { id: 'd1', name: 'Letní KD', start: '2027-07-05', end: '2027-07-09', teams: [{ team: 'Lvi', who: 'Petr' }] }),
  );
  expect(k).toMatchObject({ start: '2027-07-05', end: '2027-07-09', teams: [{ team: 'Lvi', who: 'Petr' }] });
});

test('the next dated item is the earliest from today on', () => {
  const items = [{ date: '2026-12-13' }, { date: '2026-12-27' }, { date: '2026-12-20' }, {}];
  expect(nextDated(items, '2026-12-17')).toEqual({ date: '2026-12-20' });
  expect(nextDated([{ date: '2026-12-01' }], '2026-12-17')).toBeUndefined();
});
