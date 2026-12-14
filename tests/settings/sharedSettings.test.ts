import { createMemoryStore } from '../../src/store';
import { parseNote } from '../../src/model/note';
import {
  AREAS,
  COLLECTIONS,
  DEFAULT_SETTINGS,
  ICAL_COLORS,
  ICAL_PREFIX,
  SETTINGS_PATH,
  areaOfCalendar,
  createSettingsService,
  hiddenCalendarIds,
  homePicture,
  icalCalendarId,
  nextIcalColor,
  normalizeIcalUrl,
  readSettings,
  type IcalCalendar,
} from '../../src/settings/sharedSettings';

const T0 = new Date(2026, 11, 8, 8, 26);
const live = async (s: ReturnType<typeof createMemoryStore>) => (await s.getAll()).filter((r) => !r.deleted);

test('AREAS are exactly personal and work; COLLECTIONS are God and the eight in order', () => {
  expect(AREAS.map((a) => a.id)).toEqual(['personal', 'work']);
  expect(AREAS.map((a) => a.picture)).toEqual(['PERSONAL.webp', 'WORK.webp']);
  expect(COLLECTIONS.map((c) => c.id)).toEqual([
    'god',
    'food',
    'travel',
    'entertainment',
    'health',
    'books',
    'money',
    'tools',
    'interesting',
  ]);
  expect(COLLECTIONS.map((c) => c.name)).toEqual([
    'God',
    'Food',
    'Travel',
    'Entertainment',
    'Health & Fitness',
    'Books',
    'Money',
    'Tools',
    'Interesting',
  ]);
  for (const x of [...AREAS, ...COLLECTIONS]) expect(homePicture(x.picture)).toBeTruthy();
});

test('no file: defaults, 7 habits in order, 6 questions, 9 vitamins', () => {
  const s = readSettings(null);
  expect(s.habits.map((h) => h.id)).toEqual(['workout', 'bible', 'journal', 'vitamins', 'learn', 'selfcare', 'family']);
  expect(s.habits[0]).toEqual({ id: 'workout', name: 'Work out', icon: '💪', color: '#FF3B30' });
  expect(s.habits[1].howLabel).toBe('Text I read');
  expect(s.journalQuestions.map((q) => q.id)).toEqual(['happened', 'felt', 'joy', 'grateful', 'learned', 'tomorrow']);
  expect(s.journalQuestions[0].text).toBe('Co se dnes stalo, stručně a fakticky:');
  expect(s.vitamins).toEqual(['Vitamin D', 'Omega 3', 'Psyllium', 'Zinek', 'Železo', 'Vitamin K', 'Ashwagandha', 'Kreatin', 'Magnesium']);
  expect(s).toMatchObject({ name: '', verseTranslation: '509', workoutWeeklyGoal: 0 });
});

test('a file with only name keeps the defaults for the rest', () => {
  const s = readSettings({ name: 'Sam' });
  expect(s.name).toBe('Sam');
  expect(s.habits).toEqual(DEFAULT_SETTINGS.habits);
});

test('wrongly-typed fields fall back to the defaults', () => {
  const s = readSettings({ habits: 'x', name: 5, vitamins: [1, 2], workoutWeeklyGoal: 'three' });
  expect(s.habits).toEqual(DEFAULT_SETTINGS.habits);
  expect(s.name).toBe('');
  expect(s.vitamins).toEqual(DEFAULT_SETTINGS.vitamins);
  expect(s.workoutWeeklyGoal).toBe(0);
});

test('update writes .kompas/settings.md with type settings and only the patched key', async () => {
  const store = createMemoryStore();
  await createSettingsService(store, () => T0).update({ name: 'Sam' });
  const [r] = await live(store);
  expect(r.path).toBe(SETTINGS_PATH);
  expect(r.path).toBe('.kompas/settings.md');
  const p = parseNote(r.content);
  expect(p.type).toBe('settings');
  expect(p.extra).toEqual({ name: 'Sam' });
  expect(r.dirty).toBe(true);
});

test('get after update returns the patched value; a second update keeps the first', async () => {
  const store = createMemoryStore();
  const svc = createSettingsService(store, () => T0);
  expect((await svc.get()).name).toBe('');
  await svc.update({ name: 'Sam' });
  await svc.update({ verseTranslation: '15' });
  expect(await svc.get()).toMatchObject({ name: 'Sam', verseTranslation: '15' });
  expect(await live(store)).toHaveLength(1);
});

test('a settings file with a broken header is never overwritten: update refuses', async () => {
  const store = createMemoryStore();
  const broken = '---\nid: 01SET\ntype: settings\nname: Sam\nverseTranslation: [15\n---\n';
  await store.put({
    localId: 'S',
    driveItemId: 'D',
    path: SETTINGS_PATH,
    content: broken,
    baseContent: broken,
    remoteETag: 'e',
    remoteCTag: 'c',
    dirty: false,
    pendingRename: null,
    deleted: false,
  });
  await expect(createSettingsService(store, () => T0).update({ name: 'Samuel' })).rejects.toThrow(/header/);
  const r = (await store.get('S'))!;
  expect(r.content).toBe(broken);
  expect(r.dirty).toBe(false);
});

test('calendars and newEventCalendar default to [] and "" and read back', () => {
  expect(readSettings(null).calendars).toEqual([]);
  expect(readSettings(null).newEventCalendar).toBe('');
  const s = readSettings({ calendars: [{ id: 'B', show: false, area: 'work' }], newEventCalendar: 'B' });
  expect(s.calendars).toEqual([{ id: 'B', show: false, area: 'work' }]);
  expect(s.newEventCalendar).toBe('B');
  expect(readSettings({ calendars: [{ show: true }] }).calendars).toEqual([]);
});

describe('iCal calendars', () => {
  const ical = (id: string, extra: Partial<IcalCalendar> = {}): IcalCalendar => ({
    id,
    url: `https://x.example/${id}.ics`,
    name: id,
    color: ICAL_COLORS[0],
    show: true,
    ...extra,
  });

  test('icalCalendars defaults to [] and reads back', () => {
    expect(readSettings(null).icalCalendars).toEqual([]);
    expect(readSettings({ icalCalendars: [ical('a')] }).icalCalendars).toEqual([ical('a')]);
  });

  test('a wrongly typed icalCalendars reads as []', () => {
    expect(readSettings({ icalCalendars: [{ id: 1 }] }).icalCalendars).toEqual([]);
    expect(readSettings({ icalCalendars: [{ id: 'a', url: 'u', name: 'n', color: 'c' }] }).icalCalendars).toEqual([]);
    expect(readSettings({ icalCalendars: 'x' }).icalCalendars).toEqual([]);
  });

  test('normalizeIcalUrl turns webcal into https and refuses anything not https', () => {
    expect(normalizeIcalUrl('  webcal://x.example/a.ics ')).toBe('https://x.example/a.ics');
    expect(normalizeIcalUrl('WEBCAL://x.example/a.ics')).toBe('https://x.example/a.ics');
    expect(normalizeIcalUrl('https://x.example/a.ics')).toBe('https://x.example/a.ics');
    for (const bad of ['http://x.example/a.ics', 'x.example/a.ics', '', 'https://']) expect(normalizeIcalUrl(bad)).toBeNull();
  });

  test('nextIcalColor takes the first unused colour, then cycles', () => {
    expect(ICAL_COLORS).toHaveLength(8);
    expect(nextIcalColor([])).toBe(ICAL_COLORS[0]);
    expect(nextIcalColor([ical('a', { color: ICAL_COLORS[0] }), ical('b', { color: ICAL_COLORS[1] })])).toBe(ICAL_COLORS[2]);
    expect(nextIcalColor(ICAL_COLORS.map((color, i) => ical(String(i), { color })))).toBe(ICAL_COLORS[0]);
  });

  test('icalCalendarId prefixes the id', () => {
    expect(ICAL_PREFIX).toBe('ical:');
    expect(icalCalendarId(ical('a'))).toBe('ical:a');
  });

  test('areaOfCalendar looks in iCal calendars for ical: ids, else in Google choices', () => {
    const s = {
      ...DEFAULT_SETTINGS,
      calendars: [{ id: 'g1', show: true, area: 'work' as const }],
      icalCalendars: [ical('a', { area: 'work' })],
    };
    expect(areaOfCalendar(s, 'ical:a')).toBe('work');
    expect(areaOfCalendar(s, 'g1')).toBe('work');
    expect(areaOfCalendar(s, 'zzz')).toBeUndefined();
    expect(areaOfCalendar(s, 'ical:zzz')).toBeUndefined();
  });

  test('hiddenCalendarIds lists hidden Google and hidden iCal calendars', () => {
    const s = {
      ...DEFAULT_SETTINGS,
      calendars: [
        { id: 'g1', show: true },
        { id: 'g2', show: false },
      ],
      icalCalendars: [ical('a'), ical('b', { show: false })],
    };
    expect(hiddenCalendarIds(s)).toEqual(['g2', 'ical:b']);
  });
});
