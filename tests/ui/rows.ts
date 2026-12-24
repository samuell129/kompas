// Lines of the redesigned pages: a list's names, and a detail that opens under its line.
import { fireEvent, screen, within } from '@testing-library/react-native';

/** What a screen reader says for each line of a list. */
export const linesOf = (testID: string) =>
  within(screen.getByTestId(testID))
    .getAllByRole('button')
    .map((x) => x.props.accessibilityLabel as string);

/** Opens the line "Status: Reading" to change it. */
export const openDetail = (label: string) => fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${label}: `) }));
