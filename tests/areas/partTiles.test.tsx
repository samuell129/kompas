// The parts of Personal and Work: pictures of one size with a line under each, a press opens the part.
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { PartPictures } from '../../src/areas/hubTiles';

test('every part has the same width, says its line, and opens', async () => {
  const onOpen = jest.fn();
  await render(
    <PartPictures
      onOpen={onOpen}
      parts={[
        { label: 'Tasks', picture: 'TO-DO.webp', sub: '16 open, 7 overdue', href: '/tasks' },
        { label: 'Projects', picture: 'PROJECTS.webp', sub: '3 active', href: '/projects' },
      ]}
    />,
  );
  const tiles = screen.getAllByTestId('part-tile');
  expect(tiles.map((x) => StyleSheet.flatten(x.props.style).width)).toEqual(['50%', '50%']);
  expect(screen.getByRole('button', { name: 'Tasks' }).props.accessibilityHint).toBe('16 open, 7 overdue');
  expect(screen.getByText('3 active')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Projects' }));
  expect(onOpen).toHaveBeenCalledWith('/projects');
});
