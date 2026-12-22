// The Collections page (A3 Gallery, step 6).
import { fireEvent, render, screen } from '@testing-library/react-native';
import { CollectionsGallery } from '../../src/home/HomeCards';
import { COLLECTIONS } from '../../src/settings/sharedSettings';
import { deviceStorage } from '../../src/ui/deviceStorage';

test('every collection is there and opens, also when the shelf on Home is folded', async () => {
  deviceStorage.set('kompas.flag.home.collections', '1');
  const onOpen = jest.fn();
  await render(<CollectionsGallery onOpen={onOpen} />);
  expect(screen.getAllByTestId('collection-tile').map((x) => x.props.accessibilityLabel)).toEqual(COLLECTIONS.map((c) => c.name));
  await fireEvent.press(screen.getByRole('button', { name: 'Money' }));
  expect(onOpen).toHaveBeenCalledWith('/money');
  deviceStorage.set('kompas.flag.home.collections', null);
});
