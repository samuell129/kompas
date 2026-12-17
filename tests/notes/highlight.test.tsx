// ==text== shows highlighted in Preview.
import { render, screen } from '@testing-library/react-native';
import Markdown from 'react-native-markdown-display';
import { highlightRules, markdownWithHighlight } from '../../src/notes/markdownHighlight';

test('==text== becomes a mark token and renders with a yellow background', async () => {
  const md = markdownWithHighlight();
  expect(md.parse('a ==b c== d', {})[1].children!.map((x: { type: string }) => x.type)).toEqual([
    'text',
    'mark_open',
    'text',
    'mark_close',
    'text',
  ]);
  await render(
    <Markdown markdownit={md} rules={highlightRules('#ffd60a55')}>
      {'a ==b c== d'}
    </Markdown>,
  );
  // The highlighted text sits in a wrapping Text that carries the background.
  let n = screen.getByText('b c').parent;
  while (n && !(n.type === 'Text' && n.props.style)) n = n.parent;
  expect(n).toHaveStyle({ backgroundColor: '#ffd60a55' });
});
