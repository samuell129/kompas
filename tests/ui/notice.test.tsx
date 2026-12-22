// The app-wide messages: a save that failed can be tried again, a delete or a tick can be undone.
import { Dimensions, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { clearUndo, dismissFailed, offerUndo, saveOrTell, tellFailed } from '../../src/ui/notice';
import { NoticeHost } from '../../src/ui/NoticeHost';
import { UndoToast } from '../../src/ui/UndoToast';
import { runUndo } from '../../src/ui/shortcuts';

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(async () => {
  await act(async () => {
    dismissFailed();
    clearUndo();
  });
  warn.mockRestore();
});

test('a failed save says so, and Try again saves it and takes the message away', async () => {
  await render(<NoticeHost />);
  let broken = true;
  const saved: string[] = [];
  const job = async () => {
    if (broken) throw new Error('disk full');
    saved.push('a');
  };
  let ok: boolean | undefined;
  await act(async () => {
    ok = await saveOrTell('Habit not saved', job);
  });
  expect(ok).toBe(false);
  expect(screen.getByText('Habit not saved')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.getByText('Habit not saved')).toBeTruthy()); // still broken: still there
  broken = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.queryByText('Habit not saved')).toBeNull());
  expect(saved).toEqual(['a']);
});

test('the next save of the same thing takes the failed ones first, in order, so nothing is lost or overwritten', async () => {
  await render(<NoticeHost />);
  let broken = true;
  const saved: string[] = [];
  const job = (x: string) => async () => {
    if (broken) throw new Error('no');
    saved.push(x);
  };
  await act(async () => void (await saveOrTell('Changes not saved', job('title'), { key: 'r1' })));
  await act(async () => void (await saveOrTell('Changes not saved', job('area'), { key: 'r1' })));
  broken = false;
  await act(async () => void (await saveOrTell('Changes not saved', job('title 2'), { key: 'r1' })));
  expect(saved).toEqual(['title', 'area', 'title 2']);
  expect(screen.queryByText('Changes not saved')).toBeNull();
});

test('several things that failed are counted, and Dismiss forgets them', async () => {
  await render(<NoticeHost />);
  const no = () => Promise.reject(new Error('no'));
  await act(async () => {
    await saveOrTell('Task not saved', no, { key: 'a' });
    await saveOrTell('Task not saved', no, { key: 'b' });
  });
  expect(screen.getByText('2 changes not saved')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByText('2 changes not saved')).toBeNull();
});

test('a file deleted on another device: says so, with nothing to try again', async () => {
  await render(<NoticeHost />);
  await act(async () => void (await saveOrTell('Changes not saved', () => Promise.reject(new Error('Record not found: x')))));
  expect(screen.getByText('Changes not saved: it was deleted')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

test('a failure the form itself can repeat has only Dismiss', async () => {
  await render(<NoticeHost />);
  await act(async () => tellFailed('Goal not created', new Error('no')));
  expect(screen.getByText('Goal not created')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

test('Undo by button or Ctrl+Z, the newest only; it goes away by itself', async () => {
  jest.useFakeTimers();
  try {
    await render(<NoticeHost />);
    const a = jest.fn();
    const b = jest.fn();
    await act(async () => offerUndo('Note deleted', a));
    await act(async () => offerUndo('Song deleted', b));
    expect(screen.queryByText('Note deleted')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(b).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
    expect(screen.queryByText('Song deleted')).toBeNull();

    await act(async () => offerUndo('Note deleted', a));
    await act(async () => void runUndo());
    expect(a).toHaveBeenCalledTimes(1);

    await act(async () => offerUndo('Note deleted', a, 8000));
    await act(async () => void jest.advanceTimersByTime(7900));
    expect(screen.getByText('Note deleted')).toBeTruthy();
    await act(async () => void jest.advanceTimersByTime(200));
    expect(screen.queryByText('Note deleted')).toBeNull();
    expect(a).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

test("a page's own Undo toast takes the place of the app's, so they never lie over each other", async () => {
  const { rerender } = await render(<NoticeHost />);
  await act(async () => offerUndo('Note deleted', jest.fn()));
  await rerender(
    <>
      <NoticeHost />
      <UndoToast message="Task deleted" onUndo={jest.fn()} onDone={jest.fn()} />
    </>,
  );
  await waitFor(() => expect(screen.queryByText('Note deleted')).toBeNull());
  expect(screen.getByText('Task deleted')).toBeTruthy();
});

test('a message with a long name stays inside a phone', async () => {
  const before = Dimensions.get('window');
  await act(async () => Dimensions.set({ window: { ...before, width: 390, height: 844 } }));
  await render(<NoticeHost />);
  await act(async () => offerUndo(`Done: ${'a very long task name '.repeat(6)}`, jest.fn()));
  await act(async () => tellFailed('Goal not created', new Error('no')));
  for (const id of ['undo-toast', 'failed-toast']) {
    const toast = screen.getByTestId(id).children[0] as unknown as { props: { style: object } };
    expect(StyleSheet.flatten(toast.props.style)).toMatchObject({ maxWidth: 358 });
  }
  await act(async () => Dimensions.set({ window: before }));
});
