// A chosen filter looks the same on every page: the accent blue with white text (review of 22 Dec, finding 8).
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { Chip, Segmented } from '../../src/ui/controls';
import { Dropdown } from '../../src/ui/Dropdown';
import { FilterChip } from '../../src/ui/FilterChip';

/** The pill is the box right around its text. */
const look = (text: string) => ({
  bg: StyleSheet.flatten(screen.getByText(text).parent!.props.style).backgroundColor,
  ink: StyleSheet.flatten(screen.getByText(text).props.style).color,
});

test('chips, filter pills and dropdowns share one chosen look; a switch is a light plate, as on the iPhone (24 Dec)', async () => {
  const none = jest.fn();
  await render(
    <>
      <Chip label="Books" selected onPress={none} />
      <FilterChip label="Work" selected onPress={none} />
      <Dropdown label="High" active items={[]} value="" onChange={none} />
      <Segmented options={[{ value: 'm', label: 'Month' }]} value="m" onChange={none} />
      <FilterChip label="Home" selected={false} onPress={none} />
    </>,
  );
  const chip = look('Books');
  expect(chip).toEqual({ bg: '#0066cc', ink: '#ffffff' });
  expect(look('Work')).toEqual(chip);
  expect(look('High')).toEqual(chip);
  expect(look('Month').bg).not.toBe(chip.bg);
  expect(look('Month').ink).not.toBe(chip.ink);
  expect(look('Home').bg).not.toBe(chip.bg);
});

test('no page draws a white chosen pill of its own', () => {
  const fs = jest.requireActual('fs') as { readFileSync(p: string, e: 'utf8'): string };
  for (const f of ['src/calendar/CalendarScreen.tsx', 'src/ui/Dropdown.tsx', 'src/ui/FilterChip.tsx', 'src/ui/controls.tsx'])
    expect(fs.readFileSync(f, 'utf8')).not.toMatch(/PLAIN_ON|tone="plain"/);
});
