import { AppState, Text } from 'react-native';
import { render } from '@testing-library/react-native';
import { useFocusOnActive } from '../../src/ui/useFocusOnActive';

// While focused the screen's effect is active, like a mounted useEffect.
jest.mock('expo-router', () => ({
  useFocusEffect: (cb: () => void | (() => void)) => require('react').useEffect(cb, [cb]),
}));

function Probe({ focus }: { focus: () => void }) {
  useFocusOnActive(focus);
  return <Text>probe</Text>;
}

test('focuses again when the app becomes active while the screen is focused; stops after blur', async () => {
  const handlers: ((s: string) => void)[] = [];
  const remove = jest.fn();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type: any, h: any) => {
    if (type === 'change') handlers.push(h);
    return { remove } as any;
  });
  const focus = jest.fn();
  const view = await render(<Probe focus={focus} />);
  expect(handlers).toHaveLength(1);
  handlers[0]('background');
  expect(focus).not.toHaveBeenCalled();
  handlers[0]('active');
  await new Promise((r) => setTimeout(r, 0));
  expect(focus).toHaveBeenCalledTimes(1);
  await view.unmount();
  expect(remove).toHaveBeenCalled();
});
