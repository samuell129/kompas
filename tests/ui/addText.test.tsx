// Every add button reads the same way (owner, 23 Dec 2026): "+" and the thing, as in the phone's "+" sheet.
import { render, screen } from '@testing-library/react-native';
import { addText } from '../../src/ui/addText';
import { Button } from '../../src/ui/controls';

test.each([
  ['New goal', '+ Goal'],
  ['Add account', '+ Account'],
  ['Add a recipe', '+ Recipe'],
  ['New KD event', '+ KD event'],
  ['+ New note', '+ Note'],
  ['+ Add exercise', '+ Exercise'],
])('%s reads %s', (label, text) => expect(addText(label)).toBe(text));

test.each(['Add', 'Add to To buy', 'Add 2 to To buy', 'Save', 'News', '+ Event', '+ Write the first note'])('%s stays', (label) =>
  expect(addText(label)).toBe(label),
);

test('a button shows the short text and keeps its full name for a screen reader', async () => {
  await render(<Button label="Add account" onPress={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Add account' })).toBeTruthy();
  expect(screen.getByText('+ Account')).toBeTruthy();
});
