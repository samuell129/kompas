// A time is picked, not only typed: a list of quarters on the PC, the phone's own wheel on a touch screen.
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readTime } from '../../src/ui/time';

const mockTouch = { TOUCH: false };
jest.mock('../../src/ui/touch', () => ({
  get TOUCH() {
    return mockTouch.TOUCH;
  },
  fieldSize: (n: number) => n,
}));
// eslint-disable-next-line import/first -- after the mock
import { TimeField } from '../../src/ui/TimeField.web';

test('what is typed is read as a time: 930, 9, 9:05, 21.30; the rest is not one', () => {
  expect(['930', '9', '9:05', '21.30', '0930', ' 07:15 ', ''].map(readTime)).toEqual([
    '09:30',
    '09:00',
    '09:05',
    '21:30',
    '09:30',
    '07:15',
    '',
  ]);
  expect(['25', '2561', '9:5', 'abc', '12345', '960'].map(readTime)).toEqual([null, null, null, null, null, null]);
});

let host: HTMLDivElement;
let root: Root;
const commit = jest.fn();
function Form({ start }: { start: string }) {
  const [v, setV] = useState(start);
  return <TimeField label="Starts time" value={v} onChange={setV} onCommit={commit} />;
}
const show = async (start: string) => act(async () => root.render(<Form key={start} start={start} />));
const input = () => host.querySelector('input') as HTMLInputElement;
const options = () => [...document.querySelectorAll('[role=option]')] as HTMLElement[];
const key = (k: string) =>
  act(async () => void input().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })));
const click = (el: HTMLElement) => act(async () => el.click());

beforeEach(() => {
  mockTouch.TOUCH = false;
  commit.mockReset();
  Element.prototype.scrollIntoView = jest.fn();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

test('PC: a click opens every quarter of an hour with the present one chosen; a pick saves and closes', async () => {
  await show('09:00');
  expect(options()).toHaveLength(0);
  await click(input());
  expect(options()).toHaveLength(96);
  expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled(); // it moves the page too, and that closes the list
  expect(options().find((o) => o.getAttribute('aria-selected') === 'true')?.textContent).toBe('09:00');
  await click(options().find((o) => o.textContent === '14:15')!);
  expect(input().value).toBe('14:15');
  expect(commit).toHaveBeenLastCalledWith('14:15');
  expect(options()).toHaveLength(0);
});

test('PC: the arrows step by a quarter, from an odd time to the next one; Escape closes only the list', async () => {
  await show('09:10');
  await key('ArrowDown'); // opens
  expect(options()).toHaveLength(96);
  await key('ArrowDown');
  expect(input().value).toBe('09:15');
  await key('ArrowUp');
  expect(input().value).toBe('09:00');
  const outer = jest.fn();
  document.addEventListener('keydown', outer);
  await key('Escape');
  document.removeEventListener('keydown', outer);
  expect(options()).toHaveLength(0);
  expect(outer).not.toHaveBeenCalled();
});

test('leaving the field writes 930 as 09:30 and keeps what is not a time to be corrected', async () => {
  await show('930');
  await act(async () => input().focus());
  await act(async () => input().blur());
  expect(input().value).toBe('09:30');
  expect(commit).toHaveBeenLastCalledWith('09:30');
  await show('25:99');
  await act(async () => input().focus());
  await act(async () => input().blur());
  expect(input().value).toBe('25:99');
  expect(commit).toHaveBeenLastCalledWith('25:99');
});

test('phone: the system’s own wheel, no list; it saves when the wheel is closed', async () => {
  mockTouch.TOUCH = true;
  await show('09:00');
  expect(input().type).toBe('time');
  expect(input().getAttribute('aria-label')).toBe('Starts time');
  await click(input());
  expect(options()).toHaveLength(0);
  await act(async () => input().focus());
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input(), '10:20');
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(commit).not.toHaveBeenCalled();
  await act(async () => input().blur());
  expect(commit).toHaveBeenLastCalledWith('10:20');
});
