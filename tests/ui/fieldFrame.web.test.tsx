// The frame of the field you type in (owner, 22 Dec): one line, drawn inside the field, so a dialog that
// scrolls can't cut its sides off, and without the browser's own outline on top.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TextField } from '../../src/ui/controls';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
jest.mock('@react-native/assets-registry/registry', () => ({ getAssetByID: () => undefined }), { virtual: true });

test('a focused field has one frame, inside its own edge', async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<TextField accessibilityLabel="Title" />));
  const field = host.querySelector('input')!;
  const css = () => getComputedStyle(field);
  const before = css().borderTopColor;
  expect(css().outlineStyle).toBe('none');
  await act(async () => field.focus());
  expect(css().borderTopColor).not.toBe(before);
  expect(css().boxShadow).toMatch(/inset/);
  const around = getComputedStyle(field.parentElement!);
  expect([around.borderTopWidth, around.marginLeft]).toEqual(['0px', '0px']);
  await act(async () => field.blur());
  expect(css().boxShadow).not.toMatch(/inset/);
  await act(async () => root.unmount());
});

test('the page’s frame for keyboard focus stays, but gives way to a field’s own', () => {
  const css: string = require('fs').readFileSync('public/index.html', 'utf8');
  expect(css).toMatch(/^\s*:where\(:focus-visible\) \{/m);
  expect(css).not.toMatch(/^\s*:focus-visible/m);
});
