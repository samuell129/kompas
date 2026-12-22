import { DEFAULT_HOME_LAYOUT, homeColumns, readHomeLayout, sameSide, type HomeCardId, type HomeLayout } from '../../src/home/homeLayout';
import { moveCard, toggleHidden } from '../../src/ui/cardLayout';
import { readSettings } from '../../src/settings/sharedSettings';

describe('home layout', () => {
  test('the default: today first, calendar last, none hidden', () => {
    expect(DEFAULT_HOME_LAYOUT).toEqual({ order: ['today', 'habits', 'ongoing', 'areas', 'collections', 'calendar'], hidden: [] });
    expect(readSettings(null).homeLayout).toEqual(DEFAULT_HOME_LAYOUT);
  });

  test('reading a saved layout drops unknown cards and adds missing ones at the end', () => {
    expect(readHomeLayout({ order: ['today', 'ongoing', 'weather', 'calendar'], hidden: ['areas', 'weather'] })).toEqual({
      order: ['today', 'ongoing', 'calendar', 'habits', 'areas', 'collections'],
      hidden: ['areas'],
    });
    expect(readHomeLayout('nonsense')).toEqual(DEFAULT_HOME_LAYOUT);
  });

  test('an order saved before the Today card came gets it first; one that names it keeps its place', () => {
    const old = { order: ['calendar', 'habits', 'ongoing', 'areas', 'collections'], hidden: ['areas'] };
    expect(readHomeLayout(old)).toEqual({ order: ['today', ...old.order], hidden: ['areas'] });
    expect(readHomeLayout({ order: [], hidden: [] }).order[0]).toBe('today');
    const moved = { order: ['calendar', 'habits', 'today', 'ongoing', 'areas', 'collections'], hidden: [] };
    expect(readHomeLayout(moved)).toEqual(moved);
  });

  test('moving a card swaps it with its neighbour; at either end nothing moves', () => {
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'habits', -1).order.slice(0, 2)).toEqual(['habits', 'today']);
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'today', -1)).toBe(DEFAULT_HOME_LAYOUT);
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'calendar', 1)).toBe(DEFAULT_HOME_LAYOUT);
  });

  test('moving passes over hidden cards, so every press moves the card on screen', () => {
    const layout = toggleHidden(DEFAULT_HOME_LAYOUT, 'habits');
    expect(moveCard(layout, 'ongoing', -1).order).toEqual(['ongoing', 'habits', 'today', 'areas', 'collections', 'calendar']);
  });

  test('on two columns a card moves among those of its own side', () => {
    const other = (id: HomeCardId) => (x: HomeCardId) => !sameSide(id, x);
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'ongoing', -1, other('ongoing'))).toBe(DEFAULT_HOME_LAYOUT);
    const mixed: HomeLayout = { order: ['today', 'calendar', 'ongoing', 'habits', 'areas', 'collections'], hidden: [] };
    expect(moveCard(mixed, 'habits', -1, other('habits')).order).toEqual(['habits', 'calendar', 'ongoing', 'today', 'areas', 'collections']);
  });

  test('hiding and showing', () => {
    const hidden = toggleHidden(DEFAULT_HOME_LAYOUT, 'areas');
    expect(hidden.hidden).toEqual(['areas']);
    expect(toggleHidden(hidden, 'areas').hidden).toEqual([]);
  });

  const at = { columns: 2 as 1 | 2, pair: true, shrunk: new Set<HomeCardId>(), editing: false };

  test('PC: today and habits on the left; pictures and the calendar on the right, Ongoing beside Areas', () => {
    expect(homeColumns(DEFAULT_HOME_LAYOUT, at)).toEqual([
      [['today'], ['habits']],
      [['ongoing', 'areas'], ['collections'], ['calendar']],
    ]);
  });

  test('phone: one column in the saved order, each card in a row of its own', () => {
    const order: HomeCardId[] = ['calendar', 'today', 'ongoing', 'areas', 'habits', 'collections'];
    expect(homeColumns({ order, hidden: [] }, { ...at, columns: 1, pair: false })).toEqual([order.map((id) => [id])]);
  });

  test('Ongoing and Areas stand beside each other only when one follows the other and both have something', () => {
    const apart: HomeLayout = { order: ['ongoing', 'collections', 'areas'], hidden: [] };
    expect(homeColumns(apart, at)).toEqual([[['ongoing'], ['collections'], ['areas']]]);
    expect(homeColumns(DEFAULT_HOME_LAYOUT, { ...at, shrunk: new Set(['ongoing']) })[1].slice(0, 2)).toEqual([['ongoing'], ['areas']]);
  });

  test('hidden cards are gone, and an empty side with them; while editing they keep their place', () => {
    const layout: HomeLayout = { order: DEFAULT_HOME_LAYOUT.order, hidden: ['today', 'habits', 'areas'] };
    expect(homeColumns(layout, at)).toEqual([[['ongoing'], ['collections'], ['calendar']]]);
    expect(homeColumns(layout, { ...at, editing: true })).toEqual([
      [['today'], ['habits']],
      [['ongoing'], ['areas'], ['collections'], ['calendar']],
    ]);
    expect(homeColumns({ order: DEFAULT_HOME_LAYOUT.order, hidden: [...DEFAULT_HOME_LAYOUT.order] }, at)).toEqual([]);
  });
});
