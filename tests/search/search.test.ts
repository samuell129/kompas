import type { IndexEntry } from '../../src/data/fileIndex';
import type { CalEvent } from '../../src/calendar/event';
import { docsFromEvents, docsFromIndex, searchAll } from '../../src/search/search';

const entry = (path: string, fields: Record<string, unknown>, body = ''): IndexEntry => {
  const slash = path.lastIndexOf('/');
  return { localId: `L-${path}`, path, folder: path.slice(0, slash), type: String(fields.type ?? 'note'), fields, body };
};

const ENTRIES: IndexEntry[] = [
  entry('notes/a.md', { id: 'n1' }, '# Italy trip\n\nThe best pasta in Rome was near the Pantheon.'),
  entry('notes/b.md', { id: 'n2', section: 'health' }, '# Meal plan\n\nMonday: Pasta with tuna.'),
  entry('notes/old.md', { id: 'n3', archived: true }, '# Old pasta note'),
  entry('tasks/t1.md', { id: 't1', type: 'task', title: 'Buy pasta and parmesan', status: 'open', due: '2026-12-18' }),
  entry('tasks/t2.md', { id: 't2', type: 'task', title: 'Cook pasta', status: 'done' }),
  entry('projects/p1.md', { id: 'p1', type: 'project', name: 'Kitchen', status: 'active' }, 'New shelves for pasta jars.'),
  entry('goals/g1.md', { id: 'g1', type: 'goal', name: 'Run a marathon', year: 2026, status: 'active' }),
  entry('food/recipes/r1.md', { id: 'r1', name: 'Pasta carbonara', author: 'Nonna' }, 'Guanciale, eggs, pecorino.'),
  entry('books/b1.md', { id: 'b1', name: 'Dune', author: 'Frank Herbert', labels: ['sci-fi'] }),
  entry('inbox/i1.md', { id: 'i1' }, 'pasta for the party'),
  entry('days/2026-12-18.md', { id: 'd1', type: 'day' }, 'pasta day'),
];

const EVENTS: CalEvent[] = [
  {
    id: 'e1',
    calendarId: 'cal@x',
    title: 'Pasta night at Žofie',
    start: '2026-12-19 19:00',
    end: '2026-12-19 21:00',
    allDay: false,
    location: 'Praha',
  },
  { id: 'e2', calendarId: 'cal@x', title: 'Dentist', start: '2026-12-21', end: '2026-12-22', allDay: true },
];

const docs = [...docsFromIndex(ENTRIES), ...docsFromEvents(EVENTS)];
const titles = (q: string) => searchAll(docs, q).flatMap((g) => g.hits.map((h) => h.title));

test('finds notes, tasks, projects, collection items and events; skips archived notes, the Inbox and day files', () => {
  expect(titles('pasta').sort()).toEqual(
    ['Buy pasta and parmesan', 'Cook pasta', 'Italy trip', 'Kitchen', 'Meal plan', 'Pasta carbonara', 'Pasta night at Žofie'].sort(),
  );
});

test('capitals and accents do not matter, and every word must be found', () => {
  expect(titles('zofie')).toEqual(['Pasta night at Žofie']);
  expect(titles('PASTA rome')).toEqual(['Italy trip']);
  expect(titles('pasta marathon')).toEqual([]);
  expect(titles('   ')).toEqual([]);
});

test('collection items are found by their other fields too (author, labels)', () => {
  expect(titles('herbert')).toEqual(['Dune']);
  expect(titles('sci-fi')).toEqual(['Dune']);
});

test('groups are ordered by their best hit: a title match beats a match in the text', () => {
  const groups = searchAll(docs, 'pasta');
  // Collections and events have "Pasta" at the start of a title; notes match only in the text.
  expect(
    groups
      .map((g) => g.label)
      .slice(0, 2)
      .sort(),
  ).toEqual(['Collections', 'Events']);
  expect(groups[groups.length - 1].label).toBe('Projects');
});

test('an open task comes before a done one', () => {
  const tasks = searchAll(docs, 'pasta').find((g) => g.label === 'Tasks')!;
  expect(tasks.hits.map((h) => h.title)).toEqual(['Buy pasta and parmesan', 'Cook pasta']);
  expect(tasks.hits[1].done).toBe(true);
});

test('each hit knows where it opens', () => {
  const href = (title: string) =>
    searchAll(docs, title)
      .flatMap((g) => g.hits)
      .find((h) => h.title === title)!.href;
  expect(href('Italy trip')).toBe('/note/L-notes/a.md');
  expect(href('Buy pasta and parmesan')).toBe('/task/t1');
  expect(href('Kitchen')).toBe('/project/p1');
  expect(href('Run a marathon')).toBe('/goal/g1');
  expect(href('Pasta carbonara')).toBe('/item/r1');
  expect(href('Pasta night at Žofie')).toBe('/event/cal%40x/e1');
});

test('a hit says where it lives and shows the matching text', () => {
  const hits = searchAll(docs, 'rome').flatMap((g) => g.hits);
  expect(hits[0].snippet).toContain('pasta in Rome');
  const all = searchAll(docs, 'pasta').flatMap((g) => g.hits);
  expect(all.find((h) => h.title === 'Meal plan')!.where).toBe('Health');
  expect(all.find((h) => h.title === 'Pasta carbonara')!.where).toBe('Recipe');
  expect(all.find((h) => h.title === 'Pasta night at Žofie')!.where).toBe('Sat 19 Dec, 19:00');
});

test('a group shows at most `perGroup` hits and counts the rest', () => {
  const many = Array.from({ length: 8 }, (_, i) => entry(`notes/m${i}.md`, { id: `m${i}` }, `# Soup ${i}`));
  const g = searchAll(docsFromIndex(many), 'soup', 5)[0];
  expect(g.hits).toHaveLength(5);
  expect(g.more).toBe(3);
});

test('a date that is not a date in one file or event does not stop the search', () => {
  const bad = docsFromIndex([entry('tasks/x.md', { id: 'x', type: 'task', title: 'Bad due', due: 'next week' }), ...ENTRIES]);
  expect(bad.find((d) => d.title === 'Bad due')?.where).toBe('');
  const event = { id: 'e', calendarId: 'c', title: 'Odd', start: '', end: '', allDay: true } as CalEvent;
  expect(docsFromEvents([event])[0].title).toBe('Odd');
});

test('snippets are made only for the hits shown', () => {
  const many = docsFromIndex(
    Array.from({ length: 50 }, (_, i) => entry(`notes/m${i}.md`, { id: `m${i}` }, `# Note ${i}\n\nabout zebra stripes`)),
  );
  const [g] = searchAll(many, 'zebra');
  expect(g.hits.map((h) => h.snippet)).toEqual(Array(5).fill('about zebra stripes'));
  expect(g.more).toBe(45);
});
