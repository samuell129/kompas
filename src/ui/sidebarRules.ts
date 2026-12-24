import { healthSection } from '../fitness/healthSections';

// PC (wide web windows): pushed screens (Tasks, Work, a task…) keep the sidebar beside them, so the
// app never drops to a bare back-arrow strip. This file decides what the sidebar shows for each screen.

/** The tab pages, in order (app/(tabs)/_layout.web.tsx builds its Tabs from this list). */
export const SIDEBAR_TABS = [
  { name: 'index', title: 'Home' },
  { name: 'inbox', title: 'Inbox' },
  { name: 'calendar', title: 'Calendar' },
  { name: 'areas', title: 'Areas' },
  { name: 'collections', title: 'Collections' },
  { name: 'notes', title: 'Notes' },
  { name: 'settings', title: 'Settings' },
] as const;

/**
 * What the PC sidebar lists, in order: the tab pages plus Tasks and Projects, which took the Ongoing
 * page's place (owner, 2026-12-17), and Goals (22 Dec). They are pushed pages, so the sidebar opens them by address.
 */
export const SIDEBAR_ITEMS = [
  SIDEBAR_TABS[0],
  SIDEBAR_TABS[1],
  SIDEBAR_TABS[2],
  { name: 'tasks', title: 'Tasks' },
  { name: 'projects', title: 'Projects' },
  { name: 'goals', title: 'Goals' },
  ...SIDEBAR_TABS.slice(3),
] as const;

/** The phone's bottom bar (owner, 2026-12-17). Personal and Work are pushed pages that keep the bar (PcFrame). */
export const PHONE_ITEMS = [
  { name: 'index', title: 'Home' },
  { name: 'personal', title: 'Personal' },
  { name: 'work', title: 'Work' },
  { name: 'collections', title: 'Collections' },
  { name: 'calendar', title: 'Calendar' },
] as const;

type PhoneTab = (typeof PHONE_ITEMS)[number]['name'];

/** The pages that keep the phone's bar (owner, 23 Dec: hubs and lists), and the tab lit on them. */
const PHONE_LIT: Record<string, PhoneTab> = {
  personal: 'personal',
  work: 'work',
  tasks: 'index', // opened from Home; one area's list lights that area
  projects: 'index',
  goals: 'index',
  habits: 'personal',
  journal: 'personal',
  'review/[period]': 'personal',
  'folder/[id]': 'personal',
  'day/[date]': 'calendar',
  god: 'collections',
  bible: 'collections',
  zamysleni: 'collections',
  worship: 'collections',
  sbor: 'collections',
  books: 'collections',
  food: 'collections',
  entertainment: 'collections',
  travel: 'collections',
  tools: 'collections',
  interesting: 'collections',
  money: 'collections',
  'money-page/[page]': 'collections',
  health: 'collections',
  'section/[id]': 'collections',
  routines: 'collections',
};

/** The tab lit in the phone's bar on a pushed page; null on a page for one thing (a note, a task), which has no bar.
 *  `from`: the page under it (a folder belongs to Personal or to Work). */
export function phoneTabFor(screen: string, params?: object, from?: string): PhoneTab | null {
  const lit = PHONE_LIT[screen] ?? null;
  const area = (params as { area?: unknown } | undefined)?.area;
  if (lit === 'index' && (area === 'personal' || area === 'work')) return area;
  if (screen === 'folder/[id]' && from === 'work') return 'work';
  return lit;
}

export type SidebarTab = (typeof SIDEBAR_ITEMS)[number]['name'];

/** The section each pushed screen belongs to (the route name up to its first slash). */
const SECTION: Record<string, SidebarTab> = {
  tasks: 'tasks',
  task: 'tasks',
  projects: 'projects',
  project: 'projects',
  goals: 'goals',
  goal: 'goals',
  personal: 'areas',
  work: 'areas',
  god: 'collections',
  'god-item': 'collections',
  bible: 'collections',
  zamysleni: 'collections',
  worship: 'collections',
  sbor: 'collections',
  books: 'collections',
  food: 'collections',
  entertainment: 'collections',
  travel: 'collections',
  tools: 'collections',
  interesting: 'collections',
  item: 'collections',
  money: 'collections',
  'money-page': 'collections',
  journal: 'areas',
  habits: 'areas',
  health: 'collections',
  section: 'collections',
  folder: 'areas',
  private: 'areas',
  routines: 'collections',
  routine: 'collections',
  workout: 'collections',
  day: 'calendar',
  event: 'calendar',
  note: 'notes',
  conflicts: 'settings',
  template: 'settings',
};

/** The sidebar item lit for a pushed screen: its section, else the tab it was opened from. */
export function sidebarTabFor(screen: string, from: string | undefined, params?: object): SidebarTab {
  // A note opened from Inbox carries from=inbox (owner, 21 Dec): it belongs to Inbox, also after a reload.
  if ((params as { from?: unknown } | undefined)?.from === 'inbox') return 'inbox';
  const own = SECTION[screen.split('/')[0]];
  if (own) return own;
  return SIDEBAR_ITEMS.some((x) => x.name === from) ? (from as SidebarTab) : 'index';
}

/** Screens that draw their own big title (headerTitle ''): on the PC they show no header strip at all. */
const OWN_TITLE = new Set([
  'tasks',
  'projects',
  'goals',
  'personal',
  'folder/[id]',
  'work',
  'habits',
  'journal',
  'health',
  'god',
  'day/[date]',
  'review/[period]',
]);
export const hasOwnTitle = (screen: string) => OWN_TITLE.has(screen);

/** The collection pages: a Home button under the title and no back button (owner, 20 Dec). */
const COLLECTION_HUBS = new Set(['god', 'food', 'travel', 'entertainment', 'health', 'books', 'money', 'tools', 'interesting']);
/** A region page (/travel?region=…) is a page inside Travel: it keeps its back button (owner, 21 Dec). */
export const isCollectionHub = (screen: string, params?: object) =>
  COLLECTION_HUBS.has(screen) && !(params && 'region' in params && (params as { region?: unknown }).region);

/** The address of a sidebar or phone-bar item. */
export const tabHref = (name: string) => (name === 'index' ? '/' : `/${name}`);

/** Titles of the pushed screens (the root Stack's titles, app/_layout.tsx). */
export const SCREEN_TITLES: Record<string, string> = {
  'note/[localId]': 'Note',
  'template/[localId]': 'Template',
  conflicts: 'Conflicts',
  'day/[date]': 'Day',
  habits: 'Habits',
  later: 'Later',
  tasks: 'Tasks',
  'task/[id]': 'Task',
  projects: 'Projects',
  'project/[id]': 'Project',
  goals: 'Goals',
  'goal/[id]': 'Goal',
  'review/[period]': 'Review',
  journal: 'Journal',
  personal: 'Personal',
  work: 'Work',
  god: 'God',
  bible: 'Bible verses',
  zamysleni: 'Reflections',
  worship: 'Worship',
  sbor: 'Church',
  'god-item/[id]': 'God',
  books: 'Books',
  food: 'Food',
  entertainment: 'Entertainment',
  travel: 'Travel',
  tools: 'Tools',
  interesting: 'Interesting',
  'item/[id]': 'Item',
  money: 'Money',
  'money-page/[page]': 'Money',
  'event/new': 'New event',
  'event/[cal]/[id]': 'Event',
  workout: 'Workout',
  routines: 'Routines',
  'routine/[id]': 'Routine',
  health: 'Health & Fitness',
  'section/[id]': 'Section',
  'folder/[id]': 'Folder',
  'private/[localId]': 'Private note',
};

/** What the floating back pill says: the screen under this one (for the tabs, the tab that was open). */
/**
 * Opened fresh (reload, bookmark, new window): nothing before the page, or only the tabs the router puts
 * under it without ever showing them (no tab chosen). Back then goes to the page's own sidebar section.
 */
/** A page with its own big title shows a back button on the PC only when another page opened it (Personal's
 *  Tasks tile, say), not when the sidebar did (owner, 21 Dec: "I can not return back"). */
export const ownTitleBack = (prev: { name: string; tab?: string } | undefined): boolean => !!prev && prev.name !== '(tabs)';

export const freshBack = (prev: { name: string; tab?: string } | undefined): boolean => !prev || (prev.name === '(tabs)' && !prev.tab);

/** `fallback`: the sidebar section a page opened fresh goes back to (see freshBack). */
/** Where a fresh back pill leads: the section the screen belongs to, or Home when the screen is that section itself. */
export const backSection = (screen: string, lit: string) => (screen === lit ? 'index' : lit);

export function backTitle(prev: { name: string; tab?: string; params?: object } | undefined, fallback?: string): string {
  if (freshBack(prev)) return SIDEBAR_ITEMS.find((x) => x.name === fallback)?.title ?? 'Home';
  if (!prev) return 'Home';
  // A Health & Fitness section's page is named after its section ("Health"), not "Section".
  if (prev.name === 'section/[id]') return healthSection((prev.params as { id?: string } | undefined)?.id)?.label ?? 'Section';
  if (prev.name === '(tabs)') return SIDEBAR_TABS.find((x) => x.name === prev.tab)?.title ?? 'Home';
  return SCREEN_TITLES[prev.name] ?? 'Back';
}

export type NavState = { index?: number; routes: { key: string; name: string; params?: object; state?: NavState }[] };

/** The navigator state whose routes include `key` (expo-router wraps the app's stack in a root of its own). */
export function stackHolding(state: NavState | undefined, key: string): NavState | undefined {
  if (!state) return undefined;
  if (state.routes.some((r) => r.key === key)) return state;
  for (const r of state.routes) {
    const found = stackHolding(r.state, key);
    if (found) return found;
  }
  return undefined;
}

/** Section pages that draw no big title of their own (their title lived in the header strip). */
const UNTITLED = new Set(['workout', 'conflicts']);

/** The big title the frame draws beside the back pill, or null when the page has its own or names itself. */
export const frameTitle = (screen: string): string | null => (UNTITLED.has(screen) ? (SCREEN_TITLES[screen] ?? null) : null);
