// react-native-web drops accessibilityState: without src/ui/Pressable.web.tsx a screen reader is never
// told what is ticked, chosen or open.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Text, type PressableProps } from 'react-native';
import { Pressable } from '../../src/ui/Pressable.web';

const attrs = async (props: PressableProps) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () =>
    createRoot(host).render(
      <Pressable {...props}>
        <Text>x</Text>
      </Pressable>,
    ),
  );
  const el = host.firstElementChild!;
  return Object.fromEntries(
    [...el.attributes].filter((a) => a.name === 'role' || a.name.startsWith('aria-')).map((a) => [a.name, a.value]),
  );
};

test.each<[string, PressableProps, Record<string, string>]>([
  [
    'a ticked checkbox',
    { accessibilityRole: 'checkbox', accessibilityState: { checked: true } },
    { role: 'checkbox', 'aria-checked': 'true' },
  ],
  [
    'an empty checkbox',
    { accessibilityRole: 'checkbox', accessibilityState: { checked: false } },
    { role: 'checkbox', 'aria-checked': 'false' },
  ],
  ['a chosen radio', { accessibilityRole: 'radio', accessibilityState: { selected: true } }, { role: 'radio', 'aria-checked': 'true' }],
  ['the open tab', { accessibilityRole: 'tab', accessibilityState: { selected: true } }, { role: 'tab', 'aria-selected': 'true' }],
  [
    'the open page of a menu',
    { accessibilityRole: 'link', accessibilityState: { selected: true } },
    { role: 'link', 'aria-current': 'page' },
  ],
  ['another page of a menu', { accessibilityRole: 'link', accessibilityState: { selected: false } }, { role: 'link' }],
  ['a pressed button', { accessibilityRole: 'button', accessibilityState: { selected: true } }, { role: 'button', 'aria-pressed': 'true' }],
  [
    'a folded group',
    { accessibilityRole: 'button', accessibilityState: { expanded: false } },
    { role: 'button', 'aria-expanded': 'false' },
  ],
  [
    'a disabled button',
    { accessibilityRole: 'button', accessibilityState: { disabled: true } },
    { role: 'button', 'aria-disabled': 'true' },
  ],
  [
    'a checked menu line',
    { accessibilityRole: 'menuitem', accessibilityState: { checked: true } },
    { role: 'menuitemcheckbox', 'aria-checked': 'true' },
  ],
  ['the chosen calendar day (no role: it holds a button)', { accessibilityState: { selected: true } }, { 'aria-current': 'true' }],
  ['a plain menu line', { accessibilityRole: 'menuitem', accessibilityState: { checked: undefined } }, { role: 'menuitem' }],
])('%s', async (_name, props, want) => {
  expect(await attrs(props)).toEqual(want);
});
