// PC (wide web windows): pushed screens (Tasks, Work, a task…) keep the sidebar beside them, so the
// app never drops to a bare back-arrow strip. This file decides what the sidebar shows for each screen.

/** The sidebar's tabs, in order (app/(tabs)/_layout.web.tsx builds its Tabs from this list). */
export const SIDEBAR_TABS = [
  { name: 'index', title: 'Home' },
  { name: 'inbox', title: 'Inbox' },
  { name: 'calendar', title: 'Calendar' },
  { name: 'ongoing', title: 'Ongoing' },
  { name: 'areas', title: 'Areas' },
  { name: 'collections', title: 'Collections' },
  { name: 'notes', title: 'Notes' },
  { name: 'settings', title: 'Settings' },
] as const;

export type SidebarTab = (typeof SIDEBAR_TABS)[number]['name'];

/** The section each pushed screen belongs to (the route name up to its first slash). */
const SECTION: Record<string, SidebarTab> = {
  tasks: 'ongoing',
  task: 'ongoing',
  projects: 'ongoing',
  project: 'ongoing',
  goals: 'ongoing',
  goal: 'ongoing',
  personal: 'areas',
  work: 'areas',
  god: 'areas',
  journal: 'areas',
  health: 'collections',
  routines: 'collections',
  routine: 'collections',
  workout: 'collections',
  day: 'calendar',
  event: 'calendar',
  note: 'notes',
  conflicts: 'settings',
};

/** The sidebar item lit for a pushed screen: its section, else the tab it was opened from. */
export function sidebarTabFor(screen: string, from: string | undefined): SidebarTab {
  const own = SECTION[screen.split('/')[0]];
  if (own) return own;
  return SIDEBAR_TABS.some((x) => x.name === from) ? (from as SidebarTab) : 'index';
}

/** Screens that draw their own big title (headerTitle ''): on the PC they show no header strip at all. */
const OWN_TITLE = new Set(['tasks', 'projects', 'personal', 'work', 'habits', 'health', 'day/[date]', 'review/[period]']);
export const hasOwnTitle = (screen: string) => OWN_TITLE.has(screen);

export const tabHref = (name: SidebarTab) => (name === 'index' ? '/' : `/${name}`);
