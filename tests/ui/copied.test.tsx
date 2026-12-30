// Every copy says that it happened: a button turns into "Copied", a menu that closes leaves a short message.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { CopyButton, copyAndTell } from '../../src/ui/CopyButton';
import { NoticeHost } from '../../src/ui/NoticeHost';
import { clearUndo, dismissFailed, offerUndo } from '../../src/ui/notice';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
const copy = Clipboard.setStringAsync as jest.Mock;
const later = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers();
  copy.mockReset().mockResolvedValue(true);
});
afterEach(async () => {
  await act(async () => {
    clearUndo();
    dismissFailed();
    jest.runOnlyPendingTimers();
  });
  jest.useRealTimers();
});

test('the button copies, reads Copied for two seconds, then is itself again', async () => {
  await render(<CopyButton label="Copy the command" text="npm start" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Copy the command' }));
  expect(copy).toHaveBeenCalledWith('npm start');
  expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy();
  await later(1900);
  expect(screen.getByText('Copied')).toBeTruthy();
  await later(200);
  expect(screen.getByRole('button', { name: 'Copy the command' })).toBeTruthy();
});

test('a copy that failed never says Copied', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  copy.mockRejectedValue(new Error('no'));
  await render(
    <>
      <CopyButton label="Copy" text="x" />
      <NoticeHost />
    </>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Copy' }));
  expect(screen.queryByText('Copied')).toBeNull();
  expect(screen.getByText('Not copied')).toBeTruthy();
  warn.mockRestore();
});

test('a menu’s copy leaves a message for two seconds, and an Undo that waits stays', async () => {
  await render(<NoticeHost />);
  await act(async () => offerUndo('Note deleted', () => undefined));
  await act(async () => copyAndTell('/notes/a.md', 'Path copied'));
  expect(screen.getByText('Path copied')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
  await later(2100);
  expect(screen.queryByText('Path copied')).toBeNull();
  expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
});
