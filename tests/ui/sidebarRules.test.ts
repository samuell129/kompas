import { SIDEBAR_TABS, hasOwnTitle, sidebarTabFor, tabHref } from '../../src/ui/sidebarRules';

test('the sidebar lights the section a screen belongs to, else the tab it was opened from', () => {
  expect(sidebarTabFor('tasks', 'index')).toBe('ongoing');
  expect(sidebarTabFor('task/[id]', 'index')).toBe('ongoing');
  expect(sidebarTabFor('projects', 'areas')).toBe('ongoing');
  expect(sidebarTabFor('work', 'index')).toBe('areas');
  expect(sidebarTabFor('health', 'index')).toBe('collections');
  expect(sidebarTabFor('day/[date]', 'index')).toBe('calendar');
  expect(sidebarTabFor('note/[localId]', 'index')).toBe('notes');
  expect(sidebarTabFor('conflicts', 'index')).toBe('settings');
  expect(sidebarTabFor('habits', 'areas')).toBe('areas');
  expect(sidebarTabFor('habits', undefined)).toBe('index');
});

test('section pages draw their own title, so on the PC they need no header strip', () => {
  expect(['tasks', 'projects', 'personal', 'work', 'habits', 'health'].every(hasOwnTitle)).toBe(true);
  expect(['task/[id]', 'note/[localId]', 'event/new'].some(hasOwnTitle)).toBe(false);
});

test('each sidebar tab has an address', () => {
  expect(SIDEBAR_TABS.map((x) => x.name)).toEqual(['index', 'inbox', 'calendar', 'ongoing', 'areas', 'collections', 'notes', 'settings']);
  expect(tabHref('index')).toBe('/');
  expect(tabHref('ongoing')).toBe('/ongoing');
});
