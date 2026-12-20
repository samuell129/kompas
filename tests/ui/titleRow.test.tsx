// The back pill sits on its own first row, the page's title on the second (owner, 20 Dec).
import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { PillSlot, TitleRow } from '../../src/ui/TitleRow';

test('the pill comes first, on its own row above the title', async () => {
  await render(
    <PillSlot.Provider value={{ pill: <Text>‹ Personal</Text>, claim: () => undefined }}>
      <TitleRow>
        <Text>Growth</Text>
      </TitleRow>
    </PillSlot.Provider>,
  );
  const row = screen.getByTestId('title-row');
  expect(StyleSheet.flatten(row.props.style).flexDirection).toBe('column');
  expect(screen.getByText('‹ Personal')).toBeTruthy();
  expect(screen.getByText('Growth')).toBeTruthy();
});
