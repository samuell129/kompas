// Buttons, filters and switches look 30 to 38 px high; to a finger they are at least 44 (DESIGN.md).
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Button, Chip, Segmented } from '../../src/ui/controls';
import { Dropdown } from '../../src/ui/Dropdown';
import { FilterChip } from '../../src/ui/FilterChip';

// react-native-svg asks for it on the web; no picture is drawn here.
jest.mock('@react-native/assets-registry/registry', () => ({ getAssetByID: () => undefined }), { virtual: true });

const mockScreen = { touch: true };
jest.mock('../../src/ui/touch', () => ({
  get TOUCH() {
    return mockScreen.touch;
  },
  fieldSize: (n: number) => n,
}));

const show = async (el: React.ReactElement) => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => createRoot(host).render(el));
  return host;
};

function controls(touch: boolean) {
  mockScreen.touch = touch;
  const no = () => undefined;
  return show(
    <>
      <Button label="New task" onPress={no} />
      <Chip label="Tag" onPress={no} />
      <FilterChip label="Work" selected={false} onPress={no} />
      <Dropdown label="Any priority" active={false} items={[]} value="" onChange={no} />
      <Segmented size="small" options={[{ value: 'a', label: 'List' }]} value="a" onChange={no} />
    </>,
  );
}

const boxes = (host: HTMLElement) =>
  [...host.querySelectorAll('[role=button],[role=radio]')].map((b) => {
    const box = [...b.children].find((c) => c.getAttribute('aria-hidden') === 'true') as HTMLElement | undefined;
    return [b.textContent, box ? getComputedStyle(box).minHeight : 'none'];
  });

test('on a touch screen each has a tap area of at least 44 px', async () => {
  const found = boxes(await controls(true));
  expect(found.map((x) => x[0])).toEqual(['New task', 'Tag', 'Work', 'Any priority▼', 'List']);
  expect(found.map((x) => x[1])).toEqual(Array(5).fill('44px'));
});

test('with a mouse nothing is added', async () => {
  expect(boxes(await controls(false)).map((x) => x[1])).toEqual(Array(5).fill('none'));
});
