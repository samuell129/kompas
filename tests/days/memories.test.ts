import { memoriesOf, type MemoryData } from '../../src/days/memories';
import { DEFAULT_SETTINGS } from '../../src/settings/sharedSettings';

const { habits } = DEFAULT_SETTINGS;
const questions = [
  { id: 'happy', text: 'What made me happy' },
  { id: 'hard', text: 'What was hard' },
];
const of = (today: string, d: Partial<MemoryData>) =>
  memoriesOf(today, { days: () => null, habits, questions, notes: [], tasks: [], ...d });
const day = (key: string, fields: Record<string, unknown>) => (k: string) => (k === key ? fields : null);

test('a week, a month and a year ago, in that order; days with nothing are left out', () => {
  const seen: string[] = [];
  expect(of('2026-12-22', { days: (k) => (seen.push(k), null) })).toEqual([]);
  expect(seen).toEqual(['2026-12-15', '2026-11-22', '2025-12-22']);
  expect(of('2026-12-22', { days: () => ({ 'journal-hard': 'Too much' }) }).map((m) => [m.label, m.date])).toEqual([
    ['A week ago', 'Tue 15 Dec'],
    ['A month ago', 'Sun 22 Nov'],
    ['A year ago', 'Mon 22 Dec 2025'],
  ]);
});

test('a shorter month gives its last day', () => {
  const seen: string[] = [];
  of('2028-02-29', { days: (k) => (seen.push(k), null) });
  of('2026-03-31', { days: (k) => (seen.push(k), null) });
  expect(seen).toEqual(['2028-02-22', '2028-01-29', '2027-02-28', '2026-03-24', '2026-02-28', '2025-03-31']);
});

test('one journal answer: the first answered question, tidied', () => {
  const [m] = of('2026-12-22', { days: day('2026-12-15', { 'journal-happy': '  ', 'journal-hard': ' First line\n\n\nSecond ' }) });
  expect(m).toMatchObject({ key: '2026-12-15', about: 'What was hard', text: 'First line\nSecond' });
  expect(m.lines).toEqual([]);
});

test('an answer to a question removed since still counts', () => {
  const [m] = of('2026-12-22', { days: day('2026-12-15', { 'journal-old': 'Snow' }) });
  expect(m).toMatchObject({ about: 'Journal', text: 'Snow' });
});

test('no journal: what was written at a habit, and how many habits were done', () => {
  const [m] = of('2026-12-22', { days: day('2026-12-15', { 'habit-bible': true, 'how-bible': 'Luke 2' }) });
  expect(m).toMatchObject({ about: 'Text I read', text: 'Luke 2', lines: [`1 of ${habits.length} habits`] });
});

test('no writing in the day: a note made that day, by local time', () => {
  const notes = [
    { localId: 'a', body: '# Other day\ntext', created: new Date(2026, 11, 14, 23, 50).toISOString() },
    { localId: 'b', body: '# Garden plan\ntext', created: new Date(2026, 11, 15, 0, 10).toISOString() },
    { localId: 'c', body: '# Bad date\ntext', created: 'nonsense' },
  ];
  const [m, ...rest] = of('2026-12-22', { notes });
  expect(m).toMatchObject({ about: 'Note', text: 'Garden plan', noteId: 'b' });
  expect(rest).toEqual([]);
});

test('tasks done that day: two by name, the rest counted', () => {
  const done = (title: string) => ({ title, status: 'done', completed: '2026-12-15' });
  const lines = (tasks: MemoryData['tasks']) => of('2026-12-22', { tasks })[0]?.lines;
  expect(lines([done('Wrap the presents')])).toEqual(['Done that day: Wrap the presents']);
  expect(lines(['A', 'B', 'C', 'D'].map(done))).toEqual(['Done that day: A, B and 2 more']);
  expect(lines([{ title: 'Open', status: 'open', completed: '2026-12-15' }])).toBeUndefined();
});

test('a verse alone is nothing to remember', () => {
  expect(of('2026-12-22', { days: day('2026-12-15', { verse: 'John 3:16' }) })).toEqual([]);
});
