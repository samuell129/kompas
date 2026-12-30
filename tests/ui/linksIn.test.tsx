// Web addresses typed into a field show as tappable links under it (owner, 20 Dec: "make websites clickable").
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { LinksIn, findLinks } from '../../src/ui/LinksIn';

test('findLinks: full addresses only, without the full stop or bracket after them, each once', () => {
  expect(findLinks('Viz https://recepty.cz/livance. A (http://a.cz/x) i https://recepty.cz/livance')).toEqual([
    'https://recepty.cz/livance',
    'http://a.cz/x',
  ]);
  expect(findLinks('example.com a notes.md www. www.a')).toEqual([]);
  expect(findLinks('Viz www.recepty.cz/livance, Www.a.cz. a https://www.b.cz/x')).toEqual([
    'https://www.recepty.cz/livance',
    'https://Www.a.cz',
    'https://www.b.cz/x',
  ]);
});

test('LinksIn shows each address as a link that opens it', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(<LinksIn text="Návod: https://www.youtube.com/watch?v=abc" />);
  await fireEvent.press(screen.getByRole('link', { name: 'Open www.youtube.com/watch?v=abc' }));
  expect(open).toHaveBeenCalledWith('https://www.youtube.com/watch?v=abc');
  await render(<LinksIn text="nothing here" />);
  expect(screen.queryAllByRole('link')).toHaveLength(0);
});
