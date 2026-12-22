// A picture on the internet loads only when asked: its server would see when the note is opened.
import { createImageView, isRemoteImage } from '../../src/notes/rich/remoteImage';

const node = (src: string) => ({ attrs: { src, alt: 'Cat', title: null } }) as never;

test('which pictures are on the internet', () => {
  for (const x of [
    'https://a.cz/x.png',
    'HTTP://a.cz/x',
    '//a.cz/x.png',
    ' https://a.cz/x',
    '\\\\a.cz\\x',
    'https:\\\\a.cz/x',
    'ht\ntps://a.cz/x',
  ])
    expect(isRemoteImage(x)).toBe(true);
  for (const x of ['data:image/png;base64,AA', 'blob:https://a.cz/1', 'x.png', '/kompas/x.png', '']) expect(isRemoteImage(x)).toBe(false);
});

test('one stays a button with its site until tapped; then every picture of the note shows', () => {
  const view = createImageView();
  const a = view(node('https://a.cz/x.png'));
  const b = view(node('https://b.cz/y.png'));
  expect(a.dom.querySelector('img')).toBeNull();
  const button = a.dom.querySelector('button')!;
  expect(button.textContent).toBe('Show picture from a.cz');
  expect(button.title).toContain('Cat');
  button.click();
  expect(a.dom.querySelector('img')!.getAttribute('src')).toBe('https://a.cz/x.png');
  expect(a.dom.querySelector('img')!.referrerPolicy).toBe('no-referrer');
  expect(b.dom.querySelector('img')).toBeTruthy();
  expect(view(node('https://c.cz/z.png')).dom.querySelector('img')).toBeTruthy(); // drawn later in the same note
  expect(createImageView()(node('https://a.cz/x.png')).dom.querySelector('img')).toBeNull(); // another note asks again
});

test('a picture in the note itself shows at once', () => {
  expect(createImageView()(node('data:image/png;base64,AA')).dom.querySelector('img')).toBeTruthy();
});
