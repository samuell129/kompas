// The PC's white sheet (Apple redesign, 24 Dec 2026): cards without a box, the card's own colours, and two columns
// whose pages lay themselves out for the column.
import { StyleSheet, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useTheme } from '../../src/ui/appearance';
import { GlassCard } from '../../src/ui/glass';
import { Modal } from '../../src/ui/Modal';
import { PageHeader } from '../../src/ui/PageHeader';
import { useSelected } from '../../src/ui/selected';
import { setStretched } from '../../src/ui/pageWidth';
import { Sheet, Split, useSplit, useWideSheet } from '../../src/ui/Sheet';
import { buildTheme, sheetTheme } from '../../src/ui/theme';
import { useWindowSize } from '../../src/ui/useWindowSize';

let mockWidth = 1440;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 900, scale: 1, fontScale: 1 }),
}));
beforeEach(() => (mockWidth = 1440));
afterEach(() => setStretched(false));

const card = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style);

function Seen({ id }: { id: string }) {
  const t = useTheme();
  return (
    <Text testID={id}>{`${useWindowSize().width} ${t.onWall === t.ink && String(t.onWallDanger) === t.danger ? 'card' : 'wall'}`}</Text>
  );
}

test('the colours of the wallpaper become those of the card, in light and dark', () => {
  for (const scheme of ['light', 'dark'] as const) {
    const t = buildTheme({ scheme, wallLight: 'dawn', wallDark: 'night' });
    const s = sheetTheme(t);
    expect([s.onWall, s.onWall2, s.onWallLink, s.onWallDanger]).toEqual([t.ink, t.mute, t.link, t.danger]);
    expect(s.type.largeTitle.fontSize).toBeLessThan(t.type.largeTitle.fontSize);
  }
});

test('a card on the sheet has no box, a floating one and one on the wallpaper keep it', async () => {
  await render(
    <>
      <GlassCard testID="wall" />
      <Sheet>
        <GlassCard testID="sheet-card" style={{ backgroundColor: '#ffffff', borderWidth: 1 }} />
        <GlassCard testID="floating" floating />
      </Sheet>
    </>,
  );
  expect(card('sheet-card')).toMatchObject({ backgroundColor: 'transparent', borderWidth: 0 });
  expect(card('wall').borderWidth).toBeGreaterThan(0);
  expect(card('floating').borderWidth).toBeGreaterThan(0);
});

test('a page in a column takes the column for its window; a dialog opened from it does not', async () => {
  await render(
    <Sheet>
      <Split
        list={
          <>
            <Seen id="list" />
            <Modal visible>
              <Seen id="dialog" />
              <GlassCard testID="dialog-card" />
            </Modal>
          </>
        }
        detail={<Seen id="detail" />}
      />
    </Sheet>,
  );
  const width = (id: string) => Number(String(screen.getByTestId(id).props.children).split(' ')[0]);
  expect(screen.getByTestId('list').props.children).toMatch(/card$/);
  expect(width('list')).toBeLessThanOrEqual(392);
  expect(width('list') + width('detail')).toBeLessThan(1440);
  expect(screen.getByTestId('dialog')).toHaveTextContent(/^1440/);
  expect(card('dialog-card').borderWidth).toBeGreaterThan(0);
});

// Owner, 24 Dec 2026 (B): without Stretch the sheet ends round its list and content, in the middle of what is left.
describe('the sheet on a big window', () => {
  const seen = (id: string) => Number(String(screen.getByTestId(id).props.children).split(' ')[0]);
  const Page = () => (
    <Sheet>
      <Seen id="page" />
      <Split list={<Seen id="list" />} detail={<Seen id="detail" />} />
    </Sheet>
  );
  const Wide = () => {
    useWideSheet();
    return <Seen id="wide" />;
  };
  beforeEach(() => (mockWidth = 2048));

  test('is as wide as its list and content, and centred', async () => {
    await render(<Page />);
    expect(card('sheet').maxWidth).toBe(1216);
    expect(card('sheet-room')).toMatchObject({ flexDirection: 'row', justifyContent: 'center' });
    expect([seen('list'), seen('detail')]).toEqual([392, 824]);
  });

  test('a page on it lays itself out for the sheet, not for the window', async () => {
    await render(<Page />);
    expect(seen('page')).toBe(1350);
  });

  test('Stretch gives the whole window back', async () => {
    setStretched(true);
    await render(<Page />);
    expect(card('sheet').maxWidth).toBeUndefined();
    expect([seen('page'), seen('list'), seen('detail')]).toEqual([2048, 392, 2048 - 134 - 392]);
  });

  test('a page that needs the room keeps it, and gives it back when it closes', async () => {
    const Ui = ({ wide }: { wide: boolean }) => <Sheet>{wide ? <Wide /> : <Seen id="page" />}</Sheet>;
    const r = await render(<Ui wide />);
    expect(card('sheet').maxWidth).toBeUndefined();
    expect(seen('wide')).toBe(2048);
    await r.rerender(<Ui wide={false} />);
    expect(card('sheet').maxWidth).toBe(1216);
  });

  test('a smaller window is as before', async () => {
    mockWidth = 1200;
    await render(<Page />);
    expect([seen('page'), seen('list'), seen('detail')]).toEqual([1200, 324, 1200 - 134 - 324]);
  });
});

test('two columns only where there is room', async () => {
  const Is = () => <Text testID="is">{String(useSplit())}</Text>;
  const r = await render(<Is />);
  expect(screen.getByTestId('is')).toHaveTextContent('true');
  mockWidth = 960; // 1440 px at a text size of 150 %
  await r.rerender(<Is />);
  expect(screen.getByTestId('is')).toHaveTextContent('false');
});

test('the open thing is marked in the list only', async () => {
  const Row = ({ id, at }: { id?: string; at: string }) => <Text testID={at}>{String(useSelected(id))}</Text>;
  await render(
    <Split
      selected="a"
      list={
        <>
          <Row id="a" at="a" />
          <Row id="b" at="b" />
          <Row at="none" />
        </>
      }
      detail={<Row id="a" at="detail" />}
    />,
  );
  expect(['a', 'b', 'none', 'detail'].map((x) => screen.getByTestId(x).props.children)).toEqual(['true', 'false', 'false', 'false']);
});

describe('the header of a list column', () => {
  const make = jest.fn();
  const other = jest.fn();
  const rare = jest.fn();
  beforeEach(() => jest.clearAllMocks());

  test('one thing to make: the "+" makes it; rare actions stand under the menu', async () => {
    await render(
      <Split
        list={
          <PageHeader
            title="Tasks"
            action={{ label: 'New task', onPress: make, phone: { in: 'new', name: 'Task', icon: ['add', 'plus'] } }}
            links={[{ label: 'Rearrange', onPress: rare }]}
          />
        }
        detail={null}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'New task' }));
    expect(make).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Rearrange')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'More for Tasks' }));
    await fireEvent.press(screen.getByRole('menuitem', { name: 'Rearrange' }));
    expect(rare).toHaveBeenCalledTimes(1);
  });

  test('two things to make: the "+" lists them, without one the page takes away', async () => {
    await render(
      <Split
        list={
          <PageHeader
            title="Worship"
            action={{ label: 'New song', onPress: make, phone: { in: 'new', name: 'Song', icon: ['add', 'plus'] } }}
            action2={{ label: 'New setlist', onPress: other, phone: { in: 'new', name: 'Setlist', icon: ['add', 'plus'] } }}
            links={[{ label: 'New note', onPress: rare, off: true, phone: { in: 'new', name: 'Note', icon: ['add', 'plus'] } }]}
          />
        }
        detail={null}
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'New in Worship' }));
    expect(screen.queryByRole('menuitem', { name: 'New note' })).toBeNull();
    await fireEvent.press(screen.getByRole('menuitem', { name: 'New setlist' }));
    expect(other).toHaveBeenCalledTimes(1);
  });
});
