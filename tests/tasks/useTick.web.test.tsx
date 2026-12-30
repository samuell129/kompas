// A ticked task leaves its list at once, so its line would never be seen: the save waits for the line, and is never lost.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useTick } from '../../src/tasks/useTick';
import type { Task } from '../../src/tasks/task';

const mockSet = jest.fn(async (..._: unknown[]) => ({ next: null, wasDone: false }));
jest.mock('../../src/records/useRecords', () => ({ useRecords: () => ({ setTaskStatus: mockSet }) }));

const system = (reduce: boolean) => {
  window.matchMedia = ((q: string) => ({
    matches: reduce && q.includes('reduced-motion'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as never;
};
const task = (status: string) => ({ id: 't1', title: 'Buy oak', status }) as unknown as Task;
function Row({ status }: { status: string }) {
  const { done, toggle } = useTick(task(status), new Date(2026, 11, 31));
  return <button onClick={toggle}>{done ? 'done' : 'open'}</button>;
}
let host: HTMLDivElement;
let root: Root;
const press = () => act(async () => host.querySelector('button')!.click());
const later = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
beforeEach(() => {
  jest.useFakeTimers();
  system(false);
  mockSet.mockClear();
  host = document.createElement('div');
  root = createRoot(host);
});
afterEach(() => jest.useRealTimers());

test('it looks done at once and is saved when the line is drawn', async () => {
  await act(async () => root.render(<Row status="open" />));
  await press();
  expect(host.textContent).toBe('done');
  expect(mockSet).not.toHaveBeenCalled();
  await later(400);
  expect(mockSet).toHaveBeenCalledTimes(1);
  expect(mockSet.mock.calls[0].slice(0, 2)).toEqual(['t1', 'done']);
});

test('a second press before that takes it back', async () => {
  await act(async () => root.render(<Row status="open" />));
  await press();
  await press();
  await later(400);
  expect(host.textContent).toBe('open');
  expect(mockSet).not.toHaveBeenCalled();
});

test('leaving the page or closing the app before that still saves it, once', async () => {
  await act(async () => root.render(<Row status="open" />));
  await press();
  await act(async () => void window.dispatchEvent(new Event('pagehide')));
  await act(async () => root.unmount());
  await later(400);
  expect(mockSet).toHaveBeenCalledTimes(1);
  root = createRoot(host);
  await act(async () => root.render(<Row status="open" />));
  await press();
  await act(async () => root.unmount());
  expect(mockSet).toHaveBeenCalledTimes(2);
});

test('opening again, and less motion, do not wait', async () => {
  await act(async () => root.render(<Row status="done" />));
  await press();
  expect(mockSet.mock.calls[0].slice(0, 2)).toEqual(['t1', 'open']);
  system(true);
  await act(async () => root.unmount());
  root = createRoot(host);
  await act(async () => root.render(<Row status="open" />));
  await press();
  expect(mockSet).toHaveBeenCalledTimes(2);
});
