// Settings shared by both devices, kept in .kompas/settings.md (spec 8.0). Each setting is one
// frontmatter field, so two devices changing different settings merge without a conflict.
// Areas and collections are fixed in code (owner, 2026-12-08): they match Home exactly. God is not
// an area (owner, 2026-12-14): it keeps its own Home card; old records with area god stay readable.
import type { NoteGroups } from '../notes/noteGroups';
import { DEFAULT_MONEY_LAYOUT, readMoneyLayout, type MoneyLayout } from '../money/moneyLayout';
import { DEFAULT_HOME_LAYOUT, readHomeLayout, type HomeLayout } from '../home/homeLayout';
import { DEFAULT_REMINDERS, readReminders, type ReminderSettings } from '../reminders/settings';
import { readDevices, type ReminderDevice } from '../reminders/devices';
import type { Store } from '../store/types';
import { parseNote } from '../model/note';
import { findByPath, updateFixedFile } from '../model/fixedFile';
import { DEFAULT_FOLDERS, readFolders, type PersonalFolder } from '../personal/folders';
import { readVaultHeader, type VaultHeader } from '../private/vaultCrypto';

export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: string;
  howLabel?: string; // label of the "how I completed it" text; default "How"
  retired?: boolean; // hidden from today, past ticks kept
  from?: string; // the day it was added (YYYY-MM-DD): earlier days don't count it; none = every day
}
export interface JournalQuestion {
  id: string; // answers are stored by id, so rewording a question keeps old answers
  text: string;
}
export interface Area {
  id: 'personal' | 'work';
  name: string;
  picture: string; // a file in assets/home/
}
export interface Collection {
  id: string;
  name: string;
  picture: string; // a file in assets/home/
}
/** A calendar's area: the areas plus Family, which only calendars have (owner, 2026-12-14). */
export type CalendarAreaId = Area['id'] | 'family';
/** In the order the owner listed them; each colours its calendars' events and the legend. */
export const CALENDAR_AREAS: readonly { id: CalendarAreaId; name: string; color: string }[] = [
  { id: 'personal', name: 'Personal', color: '#30B0C7' },
  { id: 'family', name: 'Family', color: '#34C759' },
  { id: 'work', name: 'Work', color: '#AF52DE' },
];
export const calendarAreaColor = (id: string | undefined): string | undefined => CALENDAR_AREAS.find((a) => a.id === id)?.color;

/** A Google calendar's choice in Kompas; a calendar not listed is shown. */
export interface CalendarChoice {
  id: string;
  show: boolean;
  area?: CalendarAreaId;
}
/** An iCal calendar added by its address (spec 2026-12-10); read only. Its events use the id `ical:<id>`. */
export interface IcalCalendar {
  id: string;
  url: string; // https:// (a webcal:// address is stored as https://); never shown again after adding
  name: string;
  color: string;
  show: boolean;
  area?: CalendarAreaId;
}
export interface SharedSettings {
  name: string; // the owner's name for the greeting
  habits: Habit[];
  journalQuestions: JournalQuestion[];
  vitamins: string[];
  verseTranslation: string; // bible.com version id
  workoutWeeklyGoal: number; // 0 = not set
  trainingWords: string[]; // event titles with these words are training (spec 8.11)
  calendars: CalendarChoice[];
  newEventCalendar: string; // '' = the primary calendar
  icalCalendars: IcalCalendar[];
  noteGroups: NoteGroups; // your own sections in a Health & Fitness section, keyed "<collection>/<section>"
  homeLayout: HomeLayout; // which of Home's cards show, in what order (Phase 5)
  moneyLayout: MoneyLayout; // the same for Money's cards (Rearrange)
  personalFolders: PersonalFolder[]; // Folders in Personal (20 Dec), in their order
  workFolders: PersonalFolder[]; // Folders in Work (21 Dec), empty to start
  vault: VaultHeader | null; // the Private password's locked key (src/private); null until set up
  vaultOther: VaultHeader[]; // passwords set on another device before the two synced (model/keepVaults.ts)
  templatesOwn: boolean; // the note templates are the owner's files now, not the starters (notes/templates.ts)
  foodCategories: string[]; // recipe categories, the owner's to add and remove (20 Dec)
  reminders: ReminderSettings; // what reminds (31 Dec)
  reminderDevices: ReminderDevice[]; // where to: each device adds itself
}

export const SETTINGS_PATH = '.kompas/settings.md';

export const AREAS: readonly Area[] = [
  { id: 'personal', name: 'Personal', picture: 'PERSONAL.webp' },
  { id: 'work', name: 'Work', picture: 'WORK.webp' },
];

export const COLLECTIONS: readonly Collection[] = [
  { id: 'god', name: 'God', picture: 'GOD.webp' },
  { id: 'food', name: 'Food', picture: 'FOOD.webp' },
  { id: 'travel', name: 'Travel', picture: 'TRAVEL.webp' },
  { id: 'entertainment', name: 'Entertainment', picture: 'ENTERTAINMENT.webp' },
  { id: 'health', name: 'Health & Fitness', picture: 'HEALTH AND FITNESS.webp' },
  { id: 'books', name: 'Books', picture: 'BOOKS.webp' },
  { id: 'money', name: 'Money', picture: 'MONEY.webp' },
  { id: 'tools', name: 'Tools', picture: 'TOOLS.webp' },
  { id: 'interesting', name: 'Interesting', picture: 'INTERESTING.webp' },
];

// require() needs a literal path, so every picture is listed once here (copied from obsidian_glass
// craft-anything/icons/vault/home).
const PICTURES: Record<string, number> = {
  'BIBLE VERSES.webp': require('../../assets/home/BIBLE VERSES.webp'),
  'GOALS.webp': require('../../assets/home/GOALS.webp'),
  'GOD.webp': require('../../assets/home/GOD.webp'),
  'CALENDAR.webp': require('../../assets/home/CALENDAR.webp'),
  'HABITS.webp': require('../../assets/home/HABITS.webp'),
  'JOURNAL.webp': require('../../assets/home/JOURNAL.webp'),
  'BOOKS.webp': require('../../assets/home/BOOKS.webp'),
  'ENTERTAINMENT.webp': require('../../assets/home/ENTERTAINMENT.webp'),
  'FOOD.webp': require('../../assets/home/FOOD.webp'),
  'FITNESS.webp': require('../../assets/home/FITNESS.webp'),
  'HEALTH.webp': require('../../assets/home/HEALTH.webp'),
  'SUPPLEMENTS.webp': require('../../assets/home/SUPPLEMENTS.webp'),
  'JIDELNICEK.webp': require('../../assets/home/JIDELNICEK.webp'),
  'ROUTINES.webp': require('../../assets/home/ROUTINES.webp'),
  'HEALTH AND FITNESS.webp': require('../../assets/home/HEALTH AND FITNESS.webp'),
  'INTERESTING.webp': require('../../assets/home/INTERESTING.webp'),
  'MONEY.webp': require('../../assets/home/MONEY.webp'),
  'PERSONAL GROWTH.webp': require('../../assets/home/PERSONAL GROWTH.webp'),
  'PERSONAL.webp': require('../../assets/home/PERSONAL.webp'),
  'PROJECTS.webp': require('../../assets/home/PROJECTS.webp'),
  'SBOR.webp': require('../../assets/home/SBOR.webp'),
  'TO-DO.webp': require('../../assets/home/TO-DO.webp'),
  'TOOLS.webp': require('../../assets/home/TOOLS.webp'),
  'TRAVEL.webp': require('../../assets/home/TRAVEL.webp'),
  'WORK.webp': require('../../assets/home/WORK.webp'),
  'WORSHIP.webp': require('../../assets/home/WORSHIP.webp'),
  'ZAMYSLENI.webp': require('../../assets/home/ZAMYSLENI.webp'),
};

/** The bundler's asset for a picture in assets/home/, for <Image source>. */
export const homePicture = (file: string): number => PICTURES[file];

export const DEFAULT_SETTINGS: SharedSettings = {
  name: '',
  habits: [
    { id: 'workout', name: 'Work out', icon: '💪', color: '#FF3B30' },
    { id: 'bible', name: 'Bible', icon: '📖', color: '#AF52DE', howLabel: 'Text I read' },
    { id: 'journal', name: 'Journal', icon: '✍️', color: '#FF9500' },
    { id: 'vitamins', name: 'Vitamins', icon: '💊', color: '#FFCC00' },
    { id: 'learn', name: 'Learn something new', icon: '🧠', color: '#007AFF' },
    { id: 'selfcare', name: 'Selfcare', icon: '💆', color: '#FF2D55' },
    { id: 'family', name: 'Quality time with family', icon: '👨‍👩‍👧', color: '#34C759' },
  ],
  journalQuestions: [
    { id: 'happened', text: 'Co se dnes stalo, stručně a fakticky:' },
    { id: 'felt', text: 'Jak jsem se dnes cítil a proč:' },
    { id: 'joy', text: 'Co mi udělalo radost nebo co bylo těžké:' },
    { id: 'grateful', text: 'Za co jsem vděčný:' },
    { id: 'learned', text: 'Co jsem se dnes naučil:' },
    { id: 'tomorrow', text: 'Co chci zítra udělat jinak nebo lépe:' },
  ],
  vitamins: ['Vitamin D', 'Omega 3', 'Psyllium', 'Zinek', 'Železo', 'Vitamin K', 'Ashwagandha', 'Kreatin', 'Magnesium'],
  verseTranslation: '509',
  workoutWeeklyGoal: 0,
  trainingWords: ['gym', 'workout', 'běh', 'plavání', 'jóga'],
  calendars: [],
  newEventCalendar: '',
  icalCalendars: [],
  noteGroups: {},
  homeLayout: DEFAULT_HOME_LAYOUT,
  moneyLayout: DEFAULT_MONEY_LAYOUT,
  personalFolders: [...DEFAULT_FOLDERS],
  workFolders: [],
  foodCategories: ['breakfast', 'lunch', 'dinner', 'dessert', 'sauce', 'traditional', 'Kristina'],
  vault: null,
  vaultOther: [],
  templatesOwn: false,
  reminders: DEFAULT_REMINDERS,
  reminderDevices: [],
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

const isGroups = (v: unknown): v is NoteGroups =>
  isObj(v) && Object.values(v).every((l) => Array.isArray(l) && l.every((g) => isObj(g) && isStr(g.id) && isStr(g.name)));

function list<T>(v: unknown, ok: (x: unknown) => boolean, fallback: T[]): T[] {
  return Array.isArray(v) && v.every(ok) ? (v as T[]) : fallback;
}

/** The settings from the file's fields; a missing or wrongly-typed field gets its default. */
export function readSettings(fields: Record<string, unknown> | null): SharedSettings {
  const f = fields ?? {};
  const d = DEFAULT_SETTINGS;
  return {
    name: isStr(f.name) ? f.name : d.name,
    habits: list(f.habits, (h) => isObj(h) && isStr(h.id) && isStr(h.name), d.habits),
    journalQuestions: list(f.journalQuestions, (q) => isObj(q) && isStr(q.id) && isStr(q.text), d.journalQuestions),
    vitamins: list(f.vitamins, isStr, d.vitamins),
    verseTranslation: isStr(f.verseTranslation) ? f.verseTranslation : d.verseTranslation,
    workoutWeeklyGoal: typeof f.workoutWeeklyGoal === 'number' ? f.workoutWeeklyGoal : d.workoutWeeklyGoal,
    trainingWords: list(f.trainingWords, isStr, d.trainingWords),
    calendars: list(f.calendars, (c) => isObj(c) && isStr(c.id) && typeof c.show === 'boolean', d.calendars),
    newEventCalendar: isStr(f.newEventCalendar) ? f.newEventCalendar : d.newEventCalendar,
    icalCalendars: list(
      f.icalCalendars,
      (c) => isObj(c) && isStr(c.id) && isStr(c.url) && isStr(c.name) && isStr(c.color) && typeof c.show === 'boolean',
      d.icalCalendars,
    ),
    noteGroups: isGroups(f.noteGroups) ? f.noteGroups : d.noteGroups,
    homeLayout: f.homeLayout === undefined ? d.homeLayout : readHomeLayout(f.homeLayout),
    moneyLayout: readMoneyLayout(f.moneyLayout),
    personalFolders: readFolders(f.personalFolders),
    workFolders: readFolders(f.workFolders, []),
    vault: readVaultHeader(f.vault),
    vaultOther: (Array.isArray(f.vaultOther) ? f.vaultOther : []).flatMap((v) => readVaultHeader(v) ?? []),
    templatesOwn: f.templatesOwn === true,
    foodCategories: list(f.foodCategories, isStr, d.foodCategories),
    reminders: readReminders(f.reminders),
    reminderDevices: readDevices(f.reminderDevices),
  };
}

export const ICAL_PREFIX = 'ical:';
export const icalCalendarId = (c: IcalCalendar): string => ICAL_PREFIX + c.id;

/** A pasted address as stored: trimmed, webcal:// as https://; null unless it is an https:// address. */
export function normalizeIcalUrl(text: string): string | null {
  const t = text.trim().replace(/^webcal:\/\//i, 'https://');
  try {
    const u = new URL(t);
    return u.protocol === 'https:' && u.hostname ? t : null;
  } catch {
    return null;
  }
}

// Colours for iCal calendars, apart from Google's usual blues, readable on light and dark.
export const ICAL_COLORS: readonly string[] = ['#E8590C', '#2F9E44', '#AE3EC9', '#1098AD', '#D6336C', '#F59F00', '#5C7CFA', '#868E96'];

/** The first colour no iCal calendar uses yet; with all used, they repeat. */
export function nextIcalColor(used: IcalCalendar[]): string {
  return ICAL_COLORS.find((c) => !used.some((u) => u.color === c)) ?? ICAL_COLORS[used.length % ICAL_COLORS.length];
}

/** The area of a calendar's events: an iCal calendar's own, else the Google calendar's choice. */
export function areaOfCalendar(s: SharedSettings, calendarId: string): CalendarAreaId | undefined {
  if (calendarId.startsWith(ICAL_PREFIX)) return s.icalCalendars.find((c) => icalCalendarId(c) === calendarId)?.area;
  return s.calendars.find((c) => c.id === calendarId)?.area;
}

/** Calendar ids whose events are hidden: Google calendars switched off and hidden iCal calendars. */
export function hiddenCalendarIds(s: SharedSettings): string[] {
  return [...s.calendars.filter((c) => !c.show).map((c) => c.id), ...s.icalCalendars.filter((c) => !c.show).map(icalCalendarId)];
}

export function createSettingsService(store: Store, now: () => Date = () => new Date()) {
  return {
    async get(): Promise<SharedSettings> {
      const r = await findByPath(store, SETTINGS_PATH);
      return readSettings(r ? parseNote(r.content).extra : null);
    },

    /**
     * Writes only the given settings, so the other device's changes to other settings merge. Given a
     * function, it gets the settings as saved right now (not as a screen last showed them), so two
     * quick changes to one list both stay.
     */
    update(patch: Partial<SharedSettings> | ((now: SharedSettings) => Partial<SharedSettings>)): Promise<void> {
      return updateFixedFile(
        store,
        SETTINGS_PATH,
        'settings',
        (f) => ({ ...f, ...(typeof patch === 'function' ? patch(readSettings(f)) : patch) }),
        now,
      );
    },
  };
}
