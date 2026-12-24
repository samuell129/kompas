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

  test('PC: the rows on the left, the calendar on the right, the collections under both', () => {
    expect(homeColumns(DEFAULT_HOME_LAYOUT, { columns: 2, editing: false })).toEqual({
      sides: [['ongoing', 'areas'], ['calendar']],
      foot: ['collections'],
    });
  });

  test('phone: one column in the saved order', () => {
    const order: HomeCardId[] = ['calendar', 'ongoing', 'areas', 'collections'];
    expect(homeColumns({ order, hidden: [] }, { columns: 1, editing: false })).toEqual({ sides: [order], foot: [] });
  });

  test('hidden cards are gone, and an empty side with them; while editing they keep their place', () => {
    const layout: HomeLayout = { order: DEFAULT_HOME_LAYOUT.order, hidden: ['calendar', 'areas'] };
    expect(homeColumns(layout, { columns: 2, editing: false })).toEqual({ sides: [['ongoing']], foot: ['collections'] });
    expect(homeColumns(layout, { columns: 2, editing: true }).sides).toEqual([['ongoing', 'areas'], ['calendar']]);
    const none = homeColumns({ order: DEFAULT_HOME_LAYOUT.order, hidden: [...DEFAULT_HOME_LAYOUT.order] }, { columns: 2, editing: false });
    expect(none).toEqual({ sides: [], foot: [] });
  });
});
