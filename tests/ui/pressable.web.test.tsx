import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Text } from 'react-native';
import { Pressable } from '../../src/ui/Pressable.web';

const show = async (el: React.ReactElement) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => createRoot(host).render(el));
  return host;
};

test('hitSlop is a real box under the control that presses it', async () => {
  const press = jest.fn();
  const host = await show(
    <Pressable accessibilityRole="button" hitSlop={{ top: 4, bottom: 8, left: 2, right: 6 }} onPress={press} style={() => ({ width: 22 })}>
      {() => <Text>x</Text>}
    </Pressable>,
  );
  const button = host.querySelector('[role=button]') as HTMLElement;
  const box = button.firstElementChild as HTMLElement;
  expect(box.getAttribute('aria-hidden')).toBe('true');
  expect(box.style.width).toBe('calc(100% + 8px)');
  expect(box.style.height).toBe('calc(100% + 12px)');
  expect(box.style.zIndex || getComputedStyle(box).zIndex).toBe('-1');
  expect(button.textContent).toBe('x');
  await act(async () => box.click());
  expect(press).toHaveBeenCalledTimes(1);
});

test('without hitSlop nothing is added', async () => {
  const host = await show(
    <Pressable accessibilityRole="button">
      <Text>x</Text>
    </Pressable>,
  );
  expect(host.querySelector('[role=button]')!.children.length).toBe(1);
});
