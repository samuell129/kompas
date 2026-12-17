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

const wrapperStyle = (text: string) => {
  let n = screen.getByText(text).parent;
  while (n && !(n.type === 'Text' && n.props.style)) n = n.parent;
  return n!;
};

test('colour tags show coloured; light mode uses the darker text shade; a stray tag stays text', async () => {
  const md = markdownWithHighlight();
  const src = 'a <span style="color:#FF6B6B">red</span> <mark style="background:#0A84FF59">blue</mark> </span> z';
  await render(
    <Markdown markdownit={md} rules={highlightRules('#ffd60a55', true)} style={{ body: { color: '#eeeeee' } }}>
      {'- **bold <span style="color:#4DA3FF">sky</span>**\n\n' + src}
    </Markdown>,
  );
  // The note's own text colour must not win over the chosen one, also inside bold.
  expect(screen.getByText('red')).toHaveStyle({ color: '#FF6B6B' });
  expect(screen.getByText('sky')).toHaveStyle({ color: '#4DA3FF' });
  expect(wrapperStyle('blue')).toHaveStyle({ backgroundColor: '#0A84FF59' });
  expect(screen.getByText(/<\/span> z/)).toBeTruthy();
  await render(
    <Markdown markdownit={md} rules={highlightRules('#ffd60a55', false)}>
      {src}
    </Markdown>,
  );
  expect(screen.getByText('red')).toHaveStyle({ color: '#D1242F' });
});
