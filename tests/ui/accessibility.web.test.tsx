// What a screen reader and the keyboard meet on the web: landmarks, headings, Escape and where focus goes.
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Modal, Text } from 'react-native';
import { Card } from '../../src/ui/Card';
import { TextField } from '../../src/ui/controls';
import { Dropdown } from '../../src/ui/Dropdown';
import { PhoneBar, Sidebar } from '../../src/ui/GlassTabBar';
import { SHRINK_MS } from '../../src/ui/motion';
import { useReturnFocus } from '../../src/ui/useReturnFocus';

jest.mock('@react-native/assets-registry/registry', () => ({ getAssetByID: () => undefined }), { virtual: true });
jest.mock('expo-router', () => ({ router: { navigate: () => undefined } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaInsetsContext: jest.requireActual('react').createContext(null),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
const show = async (ui: React.ReactElement) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(ui));
};
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});
const byLabel = (l: string) => document.querySelector<HTMLElement>(`[aria-label="${l}"]`);
/** A closed list goes back into its button first (SHRINK_MS). */
const shrunk = () => act(async () => void (await new Promise((r) => setTimeout(r, SHRINK_MS + 30))));
const press = (el: HTMLElement) => act(async () => el.click());
const key = (k: string, at: Element = document.activeElement ?? document.body) =>
  act(async () => {
    for (const type of ['keydown', 'keyup']) at.dispatchEvent(new KeyboardEvent(type, { key: k, bubbles: true, cancelable: true }));
  });

test("a card's title is a second-level heading", async () => {
  await show(<Card title="Habits" />);
  expect(host.querySelector('h2')?.textContent).toBe('Habits');
});

test.each([
  ['sidebar', Sidebar],
  ['phone bar', PhoneBar],
])('the %s is a named navigation of links, the open page marked', async (_n, Bar) => {
  const item = (name: string, focused: boolean) => ({ key: name, name, label: name, focused, onPress: () => undefined });
  await show(<Bar items={[item('index', true), item('calendar', false)]} />);
  const nav = host.querySelector('[role=navigation],nav')!;
  expect(nav.getAttribute('aria-label')).toBe('Pages');
  const links = [...nav.querySelectorAll('[role=link]')];
  expect(links.map((l) => l.getAttribute('aria-current'))).toEqual(['page', null]);
  expect(host.querySelector('[role=tab]')).toBeNull();
});

const list = (onChange: (v: string) => void = () => undefined) => (
  <Dropdown
    label="Any priority"
    active={false}
    items={[
      { value: 'a', label: 'High' },
      { value: 'b', label: 'Low' },
    ]}
    value="a"
    onChange={onChange}
  />
);

test('Escape closes an open list, gives the focus back to its button and goes no further', async () => {
  const outside = jest.fn();
  document.addEventListener('keydown', outside);
  document.addEventListener('keyup', outside); // react-native-web's Modal closes on this one
  await show(list());
  const button = byLabel('Any priority ▾')!;
  await press(button);
  expect(byLabel('High')).not.toBeNull();
  byLabel('Low')!.focus();
  await key('Escape');
  expect(document.activeElement).toBe(button);
  await shrunk();
  expect(byLabel('High')).toBeNull();
  expect(outside).not.toHaveBeenCalled(); // a dialog behind stays open
  await key('Escape');
  expect(outside).toHaveBeenCalledTimes(2); // closed: the key is the page's again
  document.removeEventListener('keydown', outside);
  document.removeEventListener('keyup', outside);
});

test('a press outside closes the list; choosing gives the focus back to its button', async () => {
  const chosen = jest.fn();
  await show(list(chosen));
  const button = byLabel('Any priority ▾')!;
  await press(button);
  await act(async () => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })));
  await shrunk();
  expect(byLabel('High')).toBeNull();
  await press(button);
  await press(byLabel('Low')!);
  expect(chosen).toHaveBeenCalledWith('b');
  expect(document.activeElement).toBe(button);
});

function Sheet({ onClose }: { onClose: () => void }) {
  useReturnFocus();
  return (
    <Modal visible onRequestClose={onClose}>
      <TextField accessibilityLabel="Title" autoFocus />
    </Modal>
  );
}
function Opener() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Text accessibilityRole="button" accessibilityLabel="New task" tabIndex={0} onPress={() => setOpen(true)}>
        +
      </Text>
      {open && <Sheet onClose={() => setOpen(false)} />}
    </>
  );
}

test('a closed dialog gives the focus back to what opened it, also when it opened in a field', async () => {
  await show(<Opener />);
  const button = byLabel('New task')!;
  button.focus();
  await press(button);
  expect(document.activeElement).toBe(byLabel('Title'));
  await key('Escape');
  expect(byLabel('Title')).toBeNull();
  expect(document.activeElement).toBe(button);
});

test('the logo next to the app name is marked as decoration', async () => {
  await show(<Sidebar items={[]} />);
  const images = [...host.querySelectorAll('img')];
  expect(images.length).toBeGreaterThan(0);
  expect(images.map((i) => i.getAttribute('alt'))).toEqual(images.map(() => ''));
});
