import { DEFAULT_HOME_LAYOUT, homeBlocks, readHomeLayout } from '../../src/home/homeLayout';
import { moveCard, toggleHidden } from '../../src/ui/cardLayout';
import { readSettings } from '../../src/settings/sharedSettings';

describe('home layout', () => {
  test('the default is today’s Home: calendar, habits, ongoing, areas, collections, none hidden', () => {
    expect(DEFAULT_HOME_LAYOUT).toEqual({ order: ['calendar', 'habits', 'ongoing', 'areas', 'collections'], hidden: [] });
    expect(readSettings(null).homeLayout).toEqual(DEFAULT_HOME_LAYOUT);
  });

  test('reading a saved layout drops unknown cards and adds missing ones at the end', () => {
    expect(readHomeLayout({ order: ['ongoing', 'weather', 'calendar'], hidden: ['areas', 'weather'] })).toEqual({
      order: ['ongoing', 'calendar', 'habits', 'areas', 'collections'],
      hidden: ['areas'],
    });
    expect(readHomeLayout('nonsense')).toEqual(DEFAULT_HOME_LAYOUT);
  });

  test('moving a card swaps it with its neighbour; at either end nothing moves', () => {
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'habits', -1).order).toEqual(['habits', 'calendar', 'ongoing', 'areas', 'collections']);
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'habits', 1).order).toEqual(['calendar', 'ongoing', 'habits', 'areas', 'collections']);
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'calendar', -1)).toBe(DEFAULT_HOME_LAYOUT);
    expect(moveCard(DEFAULT_HOME_LAYOUT, 'collections', 1)).toBe(DEFAULT_HOME_LAYOUT);
  });

  test('moving passes over hidden cards, so every press moves the card on screen', () => {
    const layout = toggleHidden(DEFAULT_HOME_LAYOUT, 'habits');
    expect(moveCard(layout, 'ongoing', -1).order).toEqual(['ongoing', 'habits', 'calendar', 'areas', 'collections']);
  });

  test('hiding and showing', () => {
    const hidden = toggleHidden(DEFAULT_HOME_LAYOUT, 'areas');
    expect(hidden.hidden).toEqual(['areas']);
    expect(toggleHidden(hidden, 'areas').hidden).toEqual([]);
  });

  const none = new Set<never>();

  test('three columns: today’s Home — calendar | habits | ongoing over areas, then collections', () => {
    expect(homeBlocks(DEFAULT_HOME_LAYOUT, 3, none, false)).toEqual([
      { kind: 'grid', columns: [['calendar'], ['habits'], ['ongoing', 'areas']] },
      { kind: 'wide', id: 'collections' },
    ]);
  });

  test('two columns: rows of two; one column: one each', () => {
    expect(homeBlocks(DEFAULT_HOME_LAYOUT, 2, none, false)[0]).toEqual({
      kind: 'rows',
      rows: [
        ['calendar', 'habits'],
        ['ongoing', 'areas'],
      ],
    });
    expect(homeBlocks(DEFAULT_HOME_LAYOUT, 1, none, false)[0]).toEqual({
      kind: 'rows',
      rows: [['calendar'], ['habits'], ['ongoing'], ['areas']],
    });
  });

  test('hidden cards are gone; while editing they show as thin rows in their place after the grid', () => {
    const layout = toggleHidden(DEFAULT_HOME_LAYOUT, 'habits');
    expect(homeBlocks(layout, 3, none, false)[0]).toEqual({ kind: 'grid', columns: [['calendar'], ['ongoing'], ['areas']] });
    expect(homeBlocks(layout, 3, none, true)).toEqual([
      { kind: 'grid', columns: [['calendar'], ['ongoing'], ['areas']] },
      { kind: 'hidden', id: 'habits' },
      { kind: 'wide', id: 'collections' },
    ]);
  });

  test('an empty card leaves the grid as a one-line row, and the next card takes its place', () => {
    expect(homeBlocks(DEFAULT_HOME_LAYOUT, 3, new Set(['ongoing'] as const), false)).toEqual([
      { kind: 'grid', columns: [['calendar'], ['habits'], ['areas']] },
      { kind: 'line', id: 'ongoing' },
      { kind: 'wide', id: 'collections' },
    ]);
  });

  test('collections moved first comes first; the grid follows it', () => {
    const layout = { order: ['collections', 'calendar', 'habits', 'ongoing', 'areas'] as const, hidden: [] };
    expect(homeBlocks({ order: [...layout.order], hidden: [] }, 3, none, false)[0]).toEqual({ kind: 'wide', id: 'collections' });
  });

  test('everything hidden leaves no empty grid', () => {
    const all = { order: DEFAULT_HOME_LAYOUT.order, hidden: [...DEFAULT_HOME_LAYOUT.order] };
    expect(homeBlocks(all, 3, none, false)).toEqual([]);
  });
});
