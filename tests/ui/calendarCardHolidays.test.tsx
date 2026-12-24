import { StyleSheet } from 'react-native';
import { screen } from '@testing-library/react-native';
import { CalendarCard } from '../../src/home/CalendarCard';
import { withRecords } from '../tasks/fixtures';

test('holidays are named, but not red (red is for today and overdue)', async () => {
  await withRecords(async () => undefined, <CalendarCard todayKey="2026-12-08" onOpen={jest.fn()} />);
  expect(screen.getByLabelText('Thursday 24 December, Štědrý den')).toBeTruthy();
  const color = StyleSheet.flatten(screen.getByTestId('home-day-2026-12-24-holiday').props.style).color;
  expect(['#d70015', '#ff6961']).not.toContain(color);
});
