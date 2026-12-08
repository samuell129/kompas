// Settings shared by both devices, kept in .kompas/settings.md (spec 8.0). Each setting is one
// frontmatter field, so two devices changing different settings merge without a conflict.
// Areas and collections are fixed in code (owner, 2026-12-08): they match Home exactly.
import type { Store } from '../store/types';
import { parseNote } from '../model/note';
import { findByPath, updateFixedFile } from '../model/fixedFile';

export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: string;
  howLabel?: string; // label of the "how I completed it" text; default "How"
  retired?: boolean; // hidden from today, past ticks kept
}
export interface JournalQuestion {
  id: string; // answers are stored by id, so rewording a question keeps old answers
  text: string;
}
export interface Area {
  id: 'personal' | 'work' | 'god';
  name: string;
  picture: string; // a file in assets/home/
}
export interface Collection {
  id: string;
  name: string;
  picture: string; // a file in assets/home/
}
/** A Google calendar's choice in Kompas; a calendar not listed is shown. */
export interface CalendarChoice {
  id: string;
  show: boolean;
  area?: Area['id'];
}
export interface SharedSettings {
  name: string; // the owner's name for the greeting
  habits: Habit[];
  journalQuestions: JournalQuestion[];
  vitamins: string[];
  verseTranslation: string; // bible.com version id
  workoutWeeklyGoal: number; // 0 = not set
  calendars: CalendarChoice[];
  newEventCalendar: string; // '' = the primary calendar
}

export const SETTINGS_PATH = '.kompas/settings.md';

export const AREAS: readonly Area[] = [
  { id: 'personal', name: 'Personal', picture: 'PERSONAL.webp' },
  { id: 'work', name: 'Work', picture: 'WORK.webp' },
  { id: 'god', name: 'God', picture: 'BIBLE VERSES.svg' }, // obsidian_glass has no God picture
];

export const COLLECTIONS: readonly Collection[] = [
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
  'BIBLE VERSES.svg': require('../../assets/home/BIBLE VERSES.svg'),
  'BOOKS.webp': require('../../assets/home/BOOKS.webp'),
  'ENTERTAINMENT.webp': require('../../assets/home/ENTERTAINMENT.webp'),
  'FOOD.webp': require('../../assets/home/FOOD.webp'),
  'HEALTH AND FITNESS.webp': require('../../assets/home/HEALTH AND FITNESS.webp'),
  'INTERESTING.webp': require('../../assets/home/INTERESTING.webp'),
  'MONEY.webp': require('../../assets/home/MONEY.webp'),
  'PERSONAL GROWTH.webp': require('../../assets/home/PERSONAL GROWTH.webp'),
  'PERSONAL.webp': require('../../assets/home/PERSONAL.webp'),
  'PROJECTS.svg': require('../../assets/home/PROJECTS.svg'),
  'SBOR.svg': require('../../assets/home/SBOR.svg'),
  'TO-DO.svg': require('../../assets/home/TO-DO.svg'),
  'TOOLS.webp': require('../../assets/home/TOOLS.webp'),
  'TRAVEL.webp': require('../../assets/home/TRAVEL.webp'),
  'WORK.webp': require('../../assets/home/WORK.webp'),
  'WORSHIP.svg': require('../../assets/home/WORSHIP.svg'),
  'ZAMYSLENI.svg': require('../../assets/home/ZAMYSLENI.svg'),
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
  calendars: [],
  newEventCalendar: '',
};

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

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
    calendars: list(f.calendars, (c) => isObj(c) && isStr(c.id) && typeof c.show === 'boolean', d.calendars),
    newEventCalendar: isStr(f.newEventCalendar) ? f.newEventCalendar : d.newEventCalendar,
  };
}

export function createSettingsService(store: Store, now: () => Date = () => new Date()) {
  return {
    async get(): Promise<SharedSettings> {
      const r = await findByPath(store, SETTINGS_PATH);
      return readSettings(r ? parseNote(r.content).extra : null);
    },

    /** Writes only the given settings, so the other device's changes to other settings merge. */
    update(patch: Partial<SharedSettings>): Promise<void> {
      return updateFixedFile(store, SETTINGS_PATH, 'settings', (f) => ({ ...f, ...patch }), now);
    },
  };
}
