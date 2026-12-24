import {
  SIDEBAR_ITEMS,
  SIDEBAR_TABS,
  backSection,
  backTitle,
  freshBack,
  frameTitle,
  stackHolding,
  hasOwnTitle,
  ownTitleBack,
  isCollectionHub,
  sidebarTabFor,
  tabHref,
  phoneTabFor,
} from '../../src/ui/sidebarRules';

test('the sidebar lights the section a screen belongs to, else the tab it was opened from', () => {
  expect(sidebarTabFor('tasks', 'index')).toBe('tasks');
  expect(sidebarTabFor('task/[id]', 'index')).toBe('tasks');
  expect(sidebarTabFor('projects', 'areas')).toBe('projects');
  expect(sidebarTabFor('project/[id]', 'index')).toBe('projects');
  expect(sidebarTabFor('goals', 'index')).toBe('goals');
  expect(sidebarTabFor('goal/[id]', 'index')).toBe('goals');
  expect(sidebarTabFor('work', 'index')).toBe('areas');
  expect(sidebarTabFor('health', 'index')).toBe('collections');
  expect(sidebarTabFor('day/[date]', 'index')).toBe('calendar');
  expect(sidebarTabFor('note/[localId]', 'index')).toBe('notes');
  expect(sidebarTabFor('conflicts', 'index')).toBe('settings');
  expect(sidebarTabFor('habits', 'areas')).toBe('areas');
  expect(sidebarTabFor('habits', 'index')).toBe('areas'); // Habits belongs to Personal (owner, 23 Dec)
});

test('section pages draw their own title, so on the PC they need no header strip', () => {
  expect(['tasks', 'projects', 'goals', 'personal', 'work', 'habits', 'health'].every(hasOwnTitle)).toBe(true);
  expect(['task/[id]', 'note/[localId]', 'event/new'].some(hasOwnTitle)).toBe(false);
});

test('the sidebar: Tasks, Projects and Goals where Ongoing was (owner, 2026-12-17); each item has an address', () => {
  expect(SIDEBAR_ITEMS.map((x) => x.name)).toEqual([
    'index',
    'inbox',
    'calendar',
    'tasks',
    'projects',
    'goals',
    'areas',
    'collections',
    'notes',
    'settings',
  ]);
  expect(SIDEBAR_TABS.map((x) => x.name)).toEqual(['index', 'inbox', 'calendar', 'areas', 'collections', 'notes', 'settings']);
  expect(tabHref('index')).toBe('/');
  expect(tabHref('tasks')).toBe('/tasks');
  expect(tabHref('projects')).toBe('/projects');
});

test('the back pill names the screen it goes back to', () => {
  expect(backTitle(undefined)).toBe('Home');
  // Opened fresh (reload, new window): the pill names the section it goes back to.
  expect(backTitle(undefined, 'collections')).toBe('Collections');
  // A fresh load puts the tabs under the page without ever showing them: no tab chosen yet.
  expect(backTitle({ name: '(tabs)' }, 'collections')).toBe('Collections');
  expect(freshBack({ name: '(tabs)' })).toBe(true);
  expect(freshBack({ name: '(tabs)', tab: 'index' })).toBe(false);
  expect(backTitle({ name: '(tabs)', tab: 'index' })).toBe('Home');
  expect(backTitle({ name: '(tabs)', tab: 'areas' })).toBe('Areas');
  expect(backTitle(undefined, 'tasks')).toBe('Tasks');
  expect(backTitle({ name: 'tasks' })).toBe('Tasks');
  expect(backTitle({ name: 'project/[id]' })).toBe('Project');
  expect(backTitle({ name: 'something-new' })).toBe('Back');
});

test('a page that is itself a sidebar section goes back Home when opened fresh, never to itself', () => {
  expect(backSection('tasks', 'tasks')).toBe('index');
  expect(backSection('task/[id]', 'tasks')).toBe('tasks');
  expect(backTitle(undefined, backSection('tasks', 'tasks'))).toBe('Home');
});

test('the stack holding a screen is found however deep the router nests it', () => {
  const stack = {
    index: 2,
    routes: [
      { key: 't', name: '(tabs)' },
      { key: 'a', name: 'tasks' },
      { key: 'b', name: 'task/[id]' },
    ],
  };
  const root = { index: 0, routes: [{ key: 'r', name: '__root', state: stack }] };
  expect(stackHolding(root, 'b')).toBe(stack);
  expect(stackHolding(root, 'nope')).toBeUndefined();
});

test('pages that draw no title get one beside the pill; detail pages and titled pages do not', () => {
  expect(frameTitle('routines')).toBeNull(); // PageHeader draws it, with its picture
  expect(frameTitle('conflicts')).toBe('Conflicts');
  expect(frameTitle('goals')).toBeNull(); // PageHeader draws it (it stood there twice)
  expect(frameTitle('journal')).toBeNull(); // PageHeader draws it (it stood there twice)
  expect(frameTitle('health')).toBeNull();
  expect(frameTitle('tasks')).toBeNull();
  expect(frameTitle('task/[id]')).toBeNull();
  expect(frameTitle('later')).toBeNull();
});

test('God draws its own title beside its crown, so the frame adds none', () => {
  expect(frameTitle('god')).toBeNull();
  expect(hasOwnTitle('god')).toBe(true);
  expect(sidebarTabFor('god', 'index')).toBe('collections'); // God is a collection, not an area
});

test('a Health & Fitness section page lights Collections, keeps its back pill on the PC, and names the pill', () => {
  expect(sidebarTabFor('section/[id]', 'index')).toBe('collections');
  // Opened from Health & Fitness: the PC shows the pill back to it beside the title.
  expect(hasOwnTitle('section/[id]')).toBe(false);
  expect(backTitle({ name: 'section/[id]', params: { id: 'jidelnicek' } })).toBe('Meal plan');
  expect(backTitle({ name: 'section/[id]', params: { id: 'nope' } })).toBe('Section');
});

test('the collections have a Home button and no back button (owner, 20 Dec)', () => {
  for (const c of ['god', 'food', 'travel', 'entertainment', 'health', 'books', 'money', 'tools', 'interesting'])
    expect(isCollectionHub(c)).toBe(true);
  for (const c of ['worship', 'item', 'personal', 'tasks']) expect(isCollectionHub(c)).toBe(false);
});

test("a Travel region page is not the collection's front page: it keeps its back button (owner, 21 Dec)", () => {
  expect(isCollectionHub('travel', { region: 'ŠUMAVA' })).toBe(false);
  expect(isCollectionHub('travel', {})).toBe(true);
  expect(isCollectionHub('travel', undefined)).toBe(true);
});

test('a note opened from Inbox belongs to Inbox: back leads there, even after a reload (owner, 21 Dec)', () => {
  expect(sidebarTabFor('note/[localId]', undefined, { localId: 'x', from: 'inbox' })).toBe('inbox');
  expect(sidebarTabFor('note/[localId]', undefined, { localId: 'x' })).toBe('notes');
});

test('a page with its own title keeps a back button on the PC when opened from another page, not from the sidebar (owner, 21 Dec)', () => {
  expect(ownTitleBack({ name: 'personal' })).toBe(true);
  expect(ownTitleBack({ name: '(tabs)', tab: 'index' })).toBe(false);
  expect(ownTitleBack(undefined)).toBe(false);
});

test('which tab of the phone bar is lit on a page, and which pages have no bar', () => {
  expect(['personal', 'tasks', 'goals', 'habits', 'journal', 'money', 'worship', 'day/[date]'].map((x) => phoneTabFor(x))).toEqual([
    'personal',
    'index',
    'index',
    'personal',
    'personal',
    'collections',
    'collections',
    'calendar',
  ]);
  expect(phoneTabFor('tasks', { area: 'work' })).toBe('work');
  expect(phoneTabFor('projects', { area: 'personal' })).toBe('personal');
  expect(phoneTabFor('folder/[id]', undefined, 'work')).toBe('work');
  expect(phoneTabFor('folder/[id]')).toBe('personal');
  for (const x of ['note/[localId]', 'task/[id]', 'event/new', 'workout', 'item/[id]', 'conflicts']) expect(phoneTabFor(x)).toBeNull();
});
