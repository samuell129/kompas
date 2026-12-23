// Small details of the design review (owner, 23 Dec 2026).
import { render, screen } from '@testing-library/react-native';
import { Bars } from '../../src/collections/collectionsUi';
import { reflectionLine } from '../../src/god/reflectionLine';
import { onBadge } from '../../src/ui/readable';

test('a count of zero draws no bar', async () => {
  await render(
    <Bars
      rows={[
        { label: 'Easy', n: 2, color: '#34c759' },
        { label: 'Medium', n: 0, color: '#ff9500' },
      ]}
    />,
  );
  expect(screen.getAllByTestId('bar')).toHaveLength(1);
  expect(screen.getByLabelText('Medium 0')).toBeTruthy();
});

test.each([
  [0, 0, 'No reflections yet'],
  [1, 1, '1 reflection, not read yet'],
  [1, 0, '1 reflection'],
  [4, 0, '4 reflections'],
  [4, 1, '4 reflections, 1 not read yet'],
  [4, 4, '4 reflections, none read yet'],
])('%i reflections, %i unread: %s', (all, unread, line) => expect(reflectionLine(all, unread)).toBe(line));

test('the icon on a folder is dark where white is hard to see', () => {
  expect(onBadge('#FFCC00')).toBe('#1d1d1f');
  expect(onBadge('#ff9500')).toBe('#1d1d1f');
  expect(onBadge('#5856D6')).toBe('#ffffff');
  expect(onBadge('rebeccapurple')).toBe('#ffffff');
});
