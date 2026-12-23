// Every text field looks the same (owner, 23 Dec 2026, pick B): pale, with a thin border, on a card or on
// the wallpaper. The grey fill is left for buttons, so a field never looks switched off.
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { TextField } from '../../src/ui/controls';
import { GlassCard } from '../../src/ui/glass';
import { contrastOf } from '../../src/ui/readable';
import { buildTheme } from '../../src/ui/theme';

const look = (label: string) => {
  const s = StyleSheet.flatten(screen.getByLabelText(label).props.style);
  return { fill: s.backgroundColor, line: s.borderColor, width: s.borderWidth };
};

test('a field on a card and one on the wallpaper look alike, and unlike a button', async () => {
  await render(
    <>
      <TextField accessibilityLabel="wall" />
      <GlassCard>
        <TextField accessibilityLabel="card" />
      </GlassCard>
    </>,
  );
  const t = buildTheme({ scheme: 'light' });
  expect(look('card')).toEqual({ fill: t.field, line: t.fieldLine, width: 1 });
  expect(look('wall')).toEqual(look('card'));
  expect(t.field).not.toBe(t.glass2);
});

test.each(['light', 'dark'] as const)(
  '%s: text and hint in a field are easy to read; more contrast makes its border stronger',
  (scheme) => {
    const t = buildTheme({ scheme });
    expect(contrastOf(t.ink, t.field)).toBeGreaterThanOrEqual(7);
    expect(contrastOf(t.mute, t.field)).toBeGreaterThanOrEqual(4.5);
    const more = buildTheme({ scheme, highContrast: true });
    expect(contrastOf(more.fieldLine, more.solidCard)).toBeGreaterThanOrEqual(3);
  },
);
