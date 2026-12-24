// A list with the open thing beside it on a wide window, and its page on its own elsewhere (24 Dec 2026).
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Text, useWindowDimensions } from 'react-native';
import { DetailRows, type Detail } from '../../src/ui/DetailRows';
import { ListPage } from '../../src/ui/ListPage';
import { NavRow, RowGroup } from '../../src/ui/Rows';
import { useBeside } from '../../src/ui/useBeside';
import { openDetail } from './rows';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({ __esModule: true, default: jest.fn() }));
const mockRouter = { push: jest.fn(), setParams: jest.fn(), navigate: jest.fn() };
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() }, useRouter: () => mockRouter }));
const size = (width: number) => (useWindowDimensions as jest.Mock).mockReturnValue({ width, height: 900, scale: 1, fontScale: 1 });
beforeEach(() => jest.clearAllMocks());

const page = (more: object = {}) => (
  <ListPage
    picture="FOOD.webp"
    title="Food"
    sub="0 recipes"
    first={<Text>First</Text>}
    overview={<Text>Overview</Text>}
    list={
      <RowGroup>
        <NavRow id="a" title="Soup" onPress={() => undefined} />
      </RowGroup>
    }
    {...more}
  />
);

test('wide: the overview stands beside the list until something is open; its line is marked', async () => {
  size(1400);
  const { rerender } = await render(page());
  const detail = () => within(screen.getByTestId('split-detail'));
  expect(detail().getByText('Overview')).toBeTruthy();
  await rerender(page({ open: 'a', detail: <Text>Soup page</Text> }));
  expect(detail().getByText('Soup page')).toBeTruthy();
  expect(detail().queryByText('Overview')).toBeNull();
  expect(screen.getByRole('button', { name: 'Soup' }).props.accessibilityState.selected).toBe(true);
});

test('narrow: one column with everything in it', async () => {
  size(800);
  await render(page());
  expect(screen.queryByTestId('split')).toBeNull();
  for (const words of ['First', 'Soup', 'Overview']) expect(screen.getByText(words)).toBeTruthy();
});

test('with nothing in it the page says what it is for, not a row of zeros', async () => {
  size(800);
  const onPress = jest.fn();
  await render(page({ empty: { text: 'Recipes to cook from.', action: { label: 'Add a recipe', onPress } } }));
  expect(screen.getByText('Recipes to cook from.')).toBeTruthy();
  for (const words of ['0 recipes', 'Soup', 'Overview']) expect(screen.queryByText(words)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Add a recipe' }));
  expect(onPress).toHaveBeenCalled();
});

function Opens({ href }: { href: string }) {
  const { onOpen } = useBeside('/item/');
  return <Text onPress={() => onOpen(href as never)}>open</Text>;
}

test('a wide window keeps the open thing in the address; a narrow one, and any other link, opens a page', async () => {
  size(1400);
  const { rerender } = await render(<Opens href="/item/x" />);
  await fireEvent.press(screen.getByText('open'));
  expect(mockRouter.setParams).toHaveBeenCalledWith({ open: 'x' });
  await rerender(<Opens href="/task/x" />);
  await fireEvent.press(screen.getByText('open'));
  expect(mockRouter.push).toHaveBeenCalledWith('/task/x');
  size(800);
  await rerender(<Opens href="/item/y" />);
  await fireEvent.press(screen.getByText('open'));
  expect(mockRouter.push).toHaveBeenLastCalledWith('/item/y');
});

test('details with nothing in them wait under one line, and one filled in there does not jump away', async () => {
  const row = (label: string, value: string): Detail => ({
    key: label,
    label,
    value: value || 'None',
    empty: !value,
    editor: <Text>{`edit ${label}`}</Text>,
  });
  const { rerender } = await render(<DetailRows rows={[row('Key', 'G'), row('Tempo', ''), row('Style', '')]} />);
  expect(screen.queryByRole('button', { name: /^Tempo/ })).toBeNull();
  await openDetail('More details');
  expect(screen.getByText('edit Tempo')).toBeTruthy();
  await rerender(<DetailRows rows={[row('Key', 'G'), row('Tempo', '72'), row('Style', '')]} />);
  expect(screen.getByText('edit Tempo')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'More details: 1 empty' })).toBeTruthy();
});
