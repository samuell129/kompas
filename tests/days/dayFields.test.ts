import {
  activeHabits, dayScore, dayStarted, habitKey, howKey, isDone, journalKey, vitaminKey, withField,
} from '../../src/days/dayFields';
import { DEFAULT_SETTINGS } from '../../src/settings/sharedSettings';
import { mergeNote } from '../../src/sync/merge';
import { parseNote } from '../../src/model/note';
import { stringify } from 'yaml';

const habits = DEFAULT_SETTINGS.habits;
const file = (fields: Record<string, unknown>) =>
  `---\n${stringify({ id: '01DAY', type: 'day', created: '2026-12-08T08:00:00.000Z', updated: '2026-12-08T08:00:00.000Z', ...fields })}---\n`;

test('keys: one field per habit, how-text, vitamin and journal answer', () => {
  expect(habitKey('bible')).toBe('habit-bible');
  expect(howKey('bible')).toBe('how-bible');
  expect(journalKey('joy')).toBe('journal-joy');
});

test('vitaminKey strips diacritics: Železo → vitamin-zelezo, Omega 3 → vitamin-omega-3', () => {
  expect(vitaminKey('Železo')).toBe('vitamin-zelezo');
  expect(vitaminKey('Omega 3')).toBe('vitamin-omega-3');
  expect(vitaminKey('Vitamin D')).toBe('vitamin-vitamin-d');
});

test('withField deletes empty values', () => {
  expect(withField({ a: 1 }, 'habit-bible', true)).toEqual({ a: 1, 'habit-bible': true });
  expect(withField({ 'habit-bible': true }, 'habit-bible', false)).toEqual({});
  expect(withField({ 'how-bible': 'J 3' }, 'how-bible', '')).toEqual({});
  expect(withField({ weight: 80 }, 'weight', null)).toEqual({});
  expect(withField({ weight: 80 }, 'weight', undefined)).toEqual({});
});

test('isDone reads the tick; no file is not done', () => {
  expect(isDone({ 'habit-bible': true }, 'bible')).toBe(true);
  expect(isDone({}, 'bible')).toBe(false);
  expect(isDone(null, 'bible')).toBe(false);
});

test('a day with only the verse is not started; a tick, a number or a typed answer starts it', () => {
  expect(dayStarted(null)).toBe(false);
  expect(dayStarted({ verse: 'Ž 31:24' })).toBe(false);
  expect(dayStarted({ 'habit-bible': true })).toBe(true);
  expect(dayStarted({ weight: 80 })).toBe(true);
  expect(dayStarted({ steps: 0 })).toBe(true);
  expect(dayStarted({ 'journal-joy': 'sun' })).toBe(true);
  expect(dayStarted({ 'vitamin-zinek': true })).toBe(true);
  expect(dayStarted({ 'how-workout': 'run' })).toBe(true);
});

test('dayScore: 3 of 7 → 43 %; no file → percent null; a retired habit is out of the total', () => {
  const f = { 'habit-workout': true, 'habit-bible': true, 'habit-learn': true };
  expect(dayScore(f, habits, '2026-12-08')).toEqual({ done: 3, total: 7, percent: 43 });
  expect(dayScore(null, habits, '2026-12-08')).toEqual({ done: 0, total: 7, percent: null });
  expect(dayScore({ verse: 'x' }, habits, '2026-12-08').percent).toBeNull();
  const retired = habits.map((h) => (h.id === 'learn' ? { ...h, retired: true } : h));
  expect(activeHabits(retired).map((h) => h.id)).not.toContain('learn');
  expect(dayScore(f, retired, '2026-12-08')).toEqual({ done: 2, total: 6, percent: 33 });
});

test('two devices tick different habits, vitamins and journal answers offline: mergeNote succeeds', () => {
  const base = file({ 'habit-workout': true });
  const local = file({ 'habit-workout': true, 'habit-bible': true, 'vitamin-zinek': true, 'journal-joy': 'slunce' });
  const remote = file({ 'habit-workout': true, 'habit-journal': true, 'vitamin-zelezo': true, 'journal-felt': 'klid' });
  const m = mergeNote(base, local, remote);
  if (!m.ok) throw new Error('expected a merge');
  expect(parseNote(m.content).extra).toEqual({
    'habit-workout': true, 'habit-bible': true, 'vitamin-zinek': true, 'journal-joy': 'slunce',
    'habit-journal': true, 'vitamin-zelezo': true, 'journal-felt': 'klid',
  });
});

test('an untick on one device merges: base has habit-workout, local deletes it, remote adds habit-bible', () => {
  const m = mergeNote(file({ 'habit-workout': true }), file({}), file({ 'habit-workout': true, 'habit-bible': true }));
  if (!m.ok) throw new Error('expected a merge');
  expect(parseNote(m.content).extra).toEqual({ 'habit-bible': true });
});

test('a vitamin key is "vitamin-" + its slug, whatever else is listed; an emoji-only name keeps "vitamin-"', () => {
  expect(vitaminKey('zinek')).toBe('vitamin-zinek');
  expect(vitaminKey('Zinek')).toBe('vitamin-zinek');
  expect(vitaminKey('💊')).toBe('vitamin-');
});

test('a habit added later counts from its day; earlier days count it only where it is ticked', () => {
  const later = [...habits, { id: 'read', name: 'Read', icon: '⭐', color: '#000000', from: '2026-12-10' }];
  const all = Object.fromEntries(habits.map((h) => [`habit-${h.id}`, true]));
  expect(dayScore(all, later, '2026-12-09')).toEqual({ done: 7, total: 7, percent: 100 });
  expect(dayScore(all, later, '2026-12-10')).toEqual({ done: 7, total: 8, percent: 88 });
  expect(dayScore({ ...all, 'habit-read': true }, later, '2026-12-09')).toEqual({ done: 8, total: 8, percent: 100 });
});
