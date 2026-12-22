import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, PixelRatio, StyleSheet, Text } from 'react-native';
import { Button, Chip, ListRow, PressScale, Segmented, TextField, withAlpha } from '../../src/ui/controls';
import { GlassCard, Paper, Surface } from '../../src/ui/glass';
import { buildTheme } from '../../src/ui/theme';

afterEach(() => jest.restoreAllMocks());

const bgOf = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).backgroundColor as string;
/** The background a pressable shows: PressScale puts it on the view inside. */
const deepBg = (id: string): string | undefined => {
  const found = JSON.stringify(screen.getByTestId(id).toJSON()).match(/"backgroundColor":"([^"]+)"/);
  return found?.[1];
};

describe('GlassCard', () => {
  test('a content card is solid, without blur', async () => {
    await render(
      <GlassCard testID="card">
        <Text>inside</Text>
      </GlassCard>,
    );
    expect(screen.getByText('inside')).toBeTruthy();
    expect(screen.queryByTestId('glass-blur')).toBeNull();
    expect(bgOf('card')).toMatch(/^#/);
  });

  test('a control has the page colour on the wallpaper and a fill on a card', async () => {
    await render(
      <>
        <Button testID="on-page" label="One" variant="secondary" onPress={() => undefined} />
        <GlassCard>
          <Button testID="on-card" label="Two" variant="secondary" onPress={() => undefined} />
        </GlassCard>
        <GlassCard floating>
          <Button testID="on-bar" label="Three" variant="secondary" onPress={() => undefined} />
        </GlassCard>
      </>,
    );
    const t = buildTheme({ scheme: 'light' });
    expect(deepBg('on-page')).toBe(t.control);
    expect(deepBg('on-card')).toBe(t.glass2);
    expect(deepBg('on-bar')).toBe(t.glass2);
  });

  test('a floating card (bars) blurs', async () => {
    await render(<GlassCard floating />);
    expect(screen.queryByTestId('glass-blur')).toBeTruthy();
  });

  test('goes solid with Reduce Transparency', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(true);
    await render(
      <GlassCard testID="card" floating>
        <Text>inside</Text>
      </GlassCard>,
    );
    await waitFor(() => expect(screen.queryByTestId('glass-blur')).toBeNull());
    const bg = StyleSheet.flatten(screen.getByTestId('card').props.style).backgroundColor;
    expect(bg === '#ffffff' || bg === '#1b1d22').toBe(true);
  });

  test('goes solid with Increase Contrast', async () => {
    jest.spyOn(AccessibilityInfo, 'isDarkerSystemColorsEnabled').mockResolvedValue(true);
    await render(<GlassCard floating />);
    await waitFor(() => expect(screen.queryByTestId('glass-blur')).toBeNull());
  });

  test('Surface and Paper render their children', async () => {
    await render(
      <Paper>
        <Surface>
          <Text>row</Text>
        </Surface>
      </Paper>,
    );
    expect(screen.getByText('row')).toBeTruthy();
  });
});

describe('Button', () => {
  test('calls onPress and is labelled', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('does nothing when disabled', async () => {
    const onPress = jest.fn();
    await render(<Button label="Save" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).not.toHaveBeenCalled();
  });

  test('primary has white text, danger red text', async () => {
    await render(
      <>
        <Button label="Go" onPress={() => undefined} />
        <Button label="Delete" variant="danger" onPress={() => undefined} />
      </>,
    );
    expect(StyleSheet.flatten(screen.getByText('Go').props.style).color).toBe('#ffffff');
    expect(['#c80014', '#ff857e']).toContain(StyleSheet.flatten(screen.getByText('Delete').props.style).color);
  });
});

describe('Segmented', () => {
  const options = [
    { value: 'edit', label: 'Edit' },
    { value: 'preview', label: 'Preview' },
  ] as const;

  test('marks the selected option and reports a change', async () => {
    const onChange = jest.fn();
    await render(<Segmented options={options} value="edit" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'Edit' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('radio', { name: 'Preview' }).props.accessibilityState.selected).toBe(false);
    await fireEvent.press(screen.getByRole('radio', { name: 'Preview' }));
    expect(onChange).toHaveBeenCalledWith('preview');
  });

  test('stacks the options at the largest text sizes so labels are not cut off', async () => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(2);
    await render(<Segmented accessibilityLabel="Mode" options={options} value="edit" onChange={() => {}} />);
    expect(StyleSheet.flatten(screen.getByLabelText('Mode').props.style).flexDirection).toBe('column');
  });

  test('stays one row at normal text size', async () => {
    jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1);
    await render(<Segmented accessibilityLabel="Mode" options={options} value="edit" onChange={() => {}} />);
    expect(StyleSheet.flatten(screen.getByLabelText('Mode').props.style).flexDirection).not.toBe('column');
  });
});

describe('PressScale', () => {
  // The animated wrapper is the host parent of the child text.
  const wrapperStyle = () => StyleSheet.flatten(screen.getByText('tap').parent!.props.style);

  test('shrinks on press by default', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await render(
      <PressScale accessibilityRole="button">
        <Text>tap</Text>
      </PressScale>,
    );
    expect(wrapperStyle().transform).toBeDefined();
  });

  test('fades instead of moving with Reduce Motion', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(
      <PressScale accessibilityRole="button">
        <Text>tap</Text>
      </PressScale>,
    );
    await waitFor(() => expect(wrapperStyle().transform).toBeUndefined());
    expect(wrapperStyle().opacity).toBeDefined();
  });
});

describe('Chip', () => {
  test('selected state is exposed', async () => {
    await render(<Chip label="Today" selected />);
    expect(screen.getByRole('button').props.accessibilityState.selected).toBe(true);
  });
});

describe('TextField', () => {
  test('shows one frame inside its edge while focused', async () => {
    await render(<TextField placeholder="Search" />);
    const css = () => StyleSheet.flatten(screen.getByPlaceholderText('Search').props.style);
    expect(css().boxShadow).toBeUndefined();
    await fireEvent(screen.getByPlaceholderText('Search'), 'focus');
    expect(css().borderColor).toMatch(/#0066cc|#0071e3/);
    expect(css().boxShadow).toMatch(/^inset 0 0 0 1px #00/);
    await fireEvent(screen.getByPlaceholderText('Search'), 'blur');
    expect(css().boxShadow).toBeUndefined();
  });
});

describe('ListRow', () => {
  test('shows title and subtitle and is pressable', async () => {
    const onPress = jest.fn();
    await render(<ListRow title="Groceries" subtitle="2 min ago" onPress={onPress} />);
    expect(screen.getByText('2 min ago')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Groceries' }));
    expect(onPress).toHaveBeenCalled();
  });
});

test('withAlpha turns a hex colour into rgba', () => {
  expect(withAlpha('#0066cc', 0.25)).toBe('rgba(0,102,204,0.25)');
});
