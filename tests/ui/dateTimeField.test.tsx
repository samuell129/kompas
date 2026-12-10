import { fireEvent, render, screen } from '@testing-library/react-native';
import { DateTimeField } from '../../src/ui/DateTimeField';

async function setup(value?: string) {
  const onChange = jest.fn();
  await render(<DateTimeField label="Due" value={value} onChange={onChange} />);
  const date = screen.getByLabelText('Due date');
  const time = screen.getByLabelText('Due time');
  const type = async (el: typeof date, text: string) => {
    await fireEvent.changeText(el, text);
    await fireEvent(el, 'blur');
  };
  return { onChange, date, time, type };
}

test('DateTimeField saves "2026-12-10 14:00", refuses "2026-02-30" and "25:00"', async () => {
  const { onChange, date, time, type } = await setup();
  await type(date, '2026-12-10');
  expect(onChange).toHaveBeenLastCalledWith('2026-12-10');
  await type(time, '14:00');
  expect(onChange).toHaveBeenLastCalledWith('2026-12-10 14:00');
  onChange.mockClear();
  await type(date, '2026-02-30');
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByText('Not a date')).toBeTruthy();
  await type(date, '2026-12-10');
  await type(time, '25:00');
  expect(onChange).not.toHaveBeenCalledWith(expect.stringContaining('25:00'));
  expect(screen.getByText('Not a time')).toBeTruthy();
});

test('shows a saved value and clearing the date clears it', async () => {
  const { onChange, date, time, type } = await setup('2026-12-10 09:30');
  expect(date.props.value).toBe('2026-12-10');
  expect(time.props.value).toBe('09:30');
  await type(date, '');
  expect(onChange).toHaveBeenLastCalledWith(undefined);
});

test('a time without a date is not saved', async () => {
  const { onChange, time, type } = await setup();
  await type(time, '10:00');
  expect(onChange).not.toHaveBeenCalled();
});

test('a time typed with no date is kept with "Add a date for this time." and saved once a date is set', async () => {
  const { onChange, date, time, type } = await setup();
  await type(time, '10:00');
  expect(screen.getByText('Add a date for this time.')).toBeTruthy();
  expect(time.props.value).toBe('10:00');
  expect(onChange).not.toHaveBeenCalled();
  await type(date, '2026-12-10');
  expect(onChange).toHaveBeenLastCalledWith('2026-12-10 10:00');
  expect(screen.queryByText('Add a date for this time.')).toBeNull();
});
