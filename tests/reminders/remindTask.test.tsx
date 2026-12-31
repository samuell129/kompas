import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { TaskScreen } from '../../src/tasks/TaskScreen';
import { addTask, fieldsOf, withRecords } from '../tasks/fixtures';
import { createSettingsService } from '../../src/settings/sharedSettings';
import * as pc from '../../src/reminders/pcReminders';
import type { RecordFields } from '../../src/records/records';

beforeEach(() => jest.useFakeTimers({ advanceTimers: true, now: new Date(2026, 11, 8, 14, 2) }));
afterEach(() => jest.useRealTimers());
const nav = { onBack: jest.fn(), onOpenTask: jest.fn(), onOpenRecord: jest.fn() };

const phone = { id: 'a', to: 'https://web.push.apple.com/a', p256dh: 'p', auth: 'a' };
async function open(fields: RecordFields, reminder?: string, reminderDevices = [phone]) {
  let id = '';
  const View = () => <TaskScreen id={id} reminder={reminder} {...nav} />;
  const out = await withRecords(
    async (r, store) => {
      id = await addTask(r, 'Call', fields);
      await createSettingsService(store).update({ reminderDevices });
    },
    <View />,
  );
  await waitFor(() => expect(screen.getByLabelText('Title')).toBeTruthy());
  return { ...out, saved: () => fieldsOf(out.store, id) };
}
const press = async (name: string | RegExp) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await act(async () => undefined);
};

test('the Remind line: a choice is saved, None too', async () => {
  const { saved } = await open({ planned: '2026-12-09 10:00' });
  await press('Remind: At the time');
  await press('1 hour before');
  await waitFor(async () => expect((await saved()).remind).toBe('1h'));
  await press('No reminder');
  await waitFor(async () => expect((await saved()).remind).toBe('off'));
  expect(screen.getByRole('button', { name: 'Remind: None' })).toBeTruthy();
});

test('a task with only a day offers mornings; without a date there is no line', async () => {
  await open({ due: '2026-12-19' });
  await press('Remind: In the morning message');
  expect(screen.getByRole('button', { name: 'A week before, 08:00' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: '10 minutes before' })).toBeNull();
  await screen.unmount();
  await open({});
  expect(screen.queryByRole('button', { name: /^Remind/ })).toBeNull();
});

test('a new date forgets the time of its own', async () => {
  const { saved } = await open({ planned: '2026-12-09 10:00', remind: 'own', remindAt: '2026-12-09 09:00' });
  await press(/^Planned/);
  await fireEvent.changeText(screen.getByLabelText('Planned date'), '2026-12-12');
  await fireEvent(screen.getByLabelText('Planned date'), 'blur');
  await waitFor(async () => expect((await saved()).planned).toBe('2026-12-12 10:00'));
  expect((await saved()).remindAt).toBeUndefined();
  expect((await saved()).remind).toBeUndefined();
});

test('opened from a reminder: in an hour, or tomorrow at the same time; the plan stays', async () => {
  const { saved } = await open({ planned: '2026-12-08 14:00' }, '14:00');
  expect(screen.getByText('Reminder from 14:00')).toBeTruthy();
  await press('In 1 hour');
  await waitFor(async () => expect((await saved()).remindAt).toBe('2026-12-08 15:02'));
  expect(screen.getByText('It rings again: Today 15:02')).toBeTruthy();
  // The line shows where it was put off to, not the rule it had.
  await press('Remind: Today 15:02');
  expect(screen.getByRole('button', { name: 'Pick a time' })).toBeSelected();
  expect(screen.getByRole('button', { name: 'At the time' })).not.toBeSelected();
  expect(screen.getByLabelText('Reminder time').props.value).toBe('15:02');
  expect((await saved()).remind).toBeUndefined();
  await press('Tomorrow');
  await waitFor(async () => expect((await saved()).remindAt).toBe('2026-12-09 14:00'));
  expect((await saved()).planned).toBe('2026-12-08 14:00');
});

test('Done on the strip finishes the task and the strip goes', async () => {
  const { saved } = await open({ planned: '2026-12-08 14:00' }, '14:00');
  await press('Done');
  await waitFor(async () => expect((await saved()).status).toBe('done'));
  expect(screen.queryByText('Reminder from 14:00')).toBeNull();
});

test('an address with something odd in it shows no strip', async () => {
  await open({ planned: '2026-12-08 14:00' }, '<b>x');
  expect(screen.queryByText(/Reminder from/)).toBeNull();
});

test('with reminders on nowhere the line does not promise one', async () => {
  await open({ planned: '2026-12-09 10:00' }, undefined, []);
  await press('Remind: Off');
  expect(screen.getByText(/Turn them on in Settings, Reminders/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: '1 hour before' })).toBeNull();
});

test('with reminders on only in this PC app the choices are there', async () => {
  Object.assign(globalThis.window, { kompasDesktop: { auth: {}, reminders: {} } });
  pc.setPcReminders(true);
  await open({ planned: '2026-12-09 10:00' }, undefined, []);
  await press('Remind: At the time');
  expect(screen.getByRole('button', { name: '1 hour before' })).toBeTruthy();
  delete (globalThis.window as { kompasDesktop?: unknown }).kompasDesktop;
});
