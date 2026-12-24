// The Collections page (A3 Gallery, step 6).
import { fireEvent, screen } from '@testing-library/react-native';
import { CollectionsGallery } from '../../src/home/HomeCards';
import { COLLECTIONS } from '../../src/settings/sharedSettings';
import { withRecords } from '../tasks/fixtures';
import { deviceStorage } from '../../src/ui/deviceStorage';

test('every collection is there and opens, also when the shelf on Home is folded', async () => {
  deviceStorage.set('kompas.flag.home.collections', '1');
  const onOpen = jest.fn();
  await withRecords(async () => undefined, <CollectionsGallery onOpen={onOpen} />);
  expect(screen.getAllByTestId('collection-tile').map((x) => x.props.accessibilityLabel)).toEqual(
    COLLECTIONS.map((c) => expect.stringMatching(new RegExp(`^${c.name}`))),
  );
  await fireEvent.press(screen.getByRole('button', { name: /^Money/ }));
  expect(onOpen).toHaveBeenCalledWith('/money');
  deviceStorage.set('kompas.flag.home.collections', null);
});
