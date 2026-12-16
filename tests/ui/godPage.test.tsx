// The God page (owner, 2026-12-16): the yellow crown as its main icon beside the title, and bigger
// section icons.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { GodHeader, GodCard } from '../../src/home/HomeCards';
import { withRecords } from '../tasks/fixtures';

test('the header shows the crown beside the title God', async () => {
  await render(<GodHeader />);
  expect(screen.getByRole('header', { name: 'God' })).toBeTruthy();
  expect(StyleSheet.flatten(screen.getByTestId('god-crown').props.style)).toMatchObject({ width: 60, height: 60 });
});

test('the section icons are 56 px', async () => {
  await withRecords(async () => undefined, <GodCard todayKey="2026-12-16" wide onOpen={() => undefined} />);
  const icons = screen.getAllByTestId('god-section-icon');
  expect(icons).toHaveLength(4);
  expect(StyleSheet.flatten(icons[0].props.style)).toMatchObject({ width: 56, height: 56 });
});
