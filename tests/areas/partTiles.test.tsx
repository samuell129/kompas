// Personal's part tiles are all one size, whether the line under the name wraps or not (owner, 20 Dec).
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { PartTiles } from '../../src/areas/hubTiles';

test('every tile fills its cell and has the same least height', async () => {
  await render(
    <PartTiles
      onOpen={() => undefined}
      parts={[
        { label: 'Tasks', picture: 'tasks', sub: '16 open, 7 overdue', href: '/tasks' },
        { label: 'Projects', picture: 'projects', sub: '3 active', href: '/projects' },
      ]}
    />,
  );
  const tiles = screen.getAllByTestId('part-tile').map((x) => StyleSheet.flatten(x.props.style));
  expect(tiles).toHaveLength(2);
  for (const s of tiles) {
    expect(s.flex).toBe(1);
    expect(s.minHeight).toBe(tiles[0].minHeight);
    expect(s.minHeight).toBeGreaterThanOrEqual(80);
  }
});
