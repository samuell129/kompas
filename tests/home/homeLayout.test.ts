import { DEFAULT_HOME_LAYOUT, homeColumns, readHomeLayout, sameSide, type HomeCardId, type HomeLayout } from '../../src/home/homeLayout';
import { moveCard, toggleHidden } from '../../src/ui/cardLayout';
import { readSettings } from '../../src/settings/sharedSettings';

describe('home layout', () => {
  test('the default: calendar last, none hidden', () => {
    expect(DEFAULT_HOME_LAYOUT).toEqual({ order: ['ongoing', 'areas', 'collections', 'calendar'], hidden: [] });
    expect(readSettings(null).homeLayout).toEqual(DEFAULT_HOME_LAYOUT);
  });

  test('a saved layout drops cards Home no longer has (Today, Habits) and adds missing ones at the end', () => {
    expect(readHomeLayout({ order: ['today', 'calendar', 'habits', 'ongoing'], hidden: ['areas', 'habits'] })).toEqual({
      order: ['calendar', 'ongoing', 'areas', 'collections'],
      hidden: ['areas'],
    });
    expect(readHomeLayout('nonsense')).toEqual(DEFAULT_HOME_LAYOUT);
  });

  test('moving a card swaps it with its neighbour; at either end nothing moves', () => {
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'areas', -1).order.slice(0, 2)).toEqual(['areas', 'ongoing']);
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'ongoing', -1)).toBe(DEFAULT_HOME_LAYOUT);
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'calendar', 1)).toBe(DEFAULT_HOME_LAYOUT);
  });

  test('moving passes over hidden cards, so every press moves the card on screen', () => {
    const layout = toggleHidden(DEFAULT_HOME_LAYOUT, 'areas');
    expect(moveCard(layout, 'collections', -1).order).toEqual(['collections', 'areas', 'ongoing', 'calendar']);
  });

  test('on two columns a card moves among those of its own side', () => {
    const other = (id: HomeCardId) => (x: HomeCardId) => !sameSide(id, x);
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'collections', 1, other('collections'))).toBe(DEFAULT_HOME_LAYOUT);
    const mixed: HomeLayout = { order: ['ongoing', 'calendar', 'areas', 'collections'], hidden: [] };
    expect(moveCard(mixed, 'areas', -1, other('areas')).order).toEqual(['areas', 'calendar', 'ongoing', 'collections']);
  });

  test('hiding and showing', () => {
    const hidden = toggleHidden(DEFAULT_HOME_LAYOUT, 'areas');
    expect(hidden.hidden).toEqual(['areas']);
    expect(toggleHidden(hidden, 'areas').hidden).toEqual([]);
  });

  const at = { columns: 2 as 1 | 2, pair: true, shrunk: new Set<HomeCardId>(), editing: false };

  test('PC: the pictures on the left, Ongoing beside Areas; the calendar on the right', () => {
    expect(homeColumns(DEFAULT_HOME_LAYOUT, at)).toEqual([[['ongoing', 'areas'], ['collections']], [['calendar']]]);
  });

  test('phone: one column in the saved order, each card in a row of its own', () => {
    const order: HomeCardId[] = ['calendar', 'ongoing', 'areas', 'collections'];
    expect(homeColumns({ order, hidden: [] }, { ...at, columns: 1, pair: false })).toEqual([order.map((id) => [id])]);
  });

  test('Ongoing and Areas stand beside each other only when one follows the other and both have something', () => {
    const apart: HomeLayout = { order: ['ongoing', 'collections', 'areas'], hidden: [] };
    expect(homeColumns(apart, at)).toEqual([[['ongoing'], ['collections'], ['areas']]]);
    expect(homeColumns(DEFAULT_HOME_LAYOUT, { ...at, shrunk: new Set(['ongoing']) })[0].slice(0, 2)).toEqual([['ongoing'], ['areas']]);
  });

  test('hidden cards are gone, and an empty side with them; while editing they keep their place', () => {
    const layout: HomeLayout = { order: DEFAULT_HOME_LAYOUT.order, hidden: ['calendar', 'areas'] };
    expect(homeColumns(layout, at)).toEqual([[['ongoing'], ['collections']]]);
    expect(homeColumns(layout, { ...at, editing: true })).toEqual([[['ongoing'], ['areas'], ['collections']], [['calendar']]]);
    expect(homeColumns({ order: DEFAULT_HOME_LAYOUT.order, hidden: [...DEFAULT_HOME_LAYOUT.order] }, at)).toEqual([]);
  });
});
